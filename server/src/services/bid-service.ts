import { AuctionStatus, type Prisma } from "@prisma/client";
import {
  AppError,
  errors,
  isPrismaKnownError,
} from "../lib/errors.js";
import {
  emitAuctionEvent,
  emitNotification,
} from "../lib/events.js";
import { prisma } from "../lib/prisma.js";
import {
  bid as serializeBid,
  notification as serializeNotification,
} from "../lib/serializers.js";
import { getAuctionDetail } from "./auction-service.js";
import {
  enforceBidRateLimit,
  getIdempotentResult,
  invalidateAuction,
  setIdempotentResult,
} from "./cache-service.js";
import { watcherCount } from "./presence-service.js";
import { buildCloseJobId, scheduleClose } from "./queue-service.js";
import type { PlaceBidResult } from "../types.js";

type LockedAuction = {
  id: string;
  title: string;
  sellerId: string;
  startsAt: Date;
  endsAt: Date;
  status: AuctionStatus;
  currentPrice: number;
  minIncrement: number;
  version: number;
  extensionThresholdSeconds: number;
  extensionSeconds: number;
  closeJobId: string | null;
};

type TxOutcome =
  | {
      kind: "ok";
      bidId: string;
      extended: boolean;
      newEndsAt: string | null;
      version: number;
      closeJobId: string | null;
      previousCloseJobId: string | null;
      notificationId: string | null;
      outbidUserId: string | null;
    }
  | { kind: "duplicate"; bidId: string }
  | { kind: "stale"; currentVersion: number };

type StoredBid = Prisma.BidGetPayload<{
  include: { bidder: { select: { id: true; displayName: true } } };
}>;

export type PlaceBidInput = {
  auctionId: string;
  userId: string;
  amount: number;
  idempotencyKey: string;
  expectedVersion?: number;
};

export async function placeBid(input: PlaceBidInput): Promise<PlaceBidResult> {
  const { auctionId, userId, amount, idempotencyKey: key, expectedVersion } = input;

  // Replays never consume a rate-limit token and never reach the write path.
  const cached = await getIdempotentResult(userId, key);
  if (cached) {
    assertSameIntent(cached, auctionId, amount);
    return { ...cached, duplicate: true };
  }

  await enforceBidRateLimit(userId, auctionId);

  let outcome: TxOutcome;
  try {
    outcome = await prisma.$transaction(async (tx) => {
      const existing = await tx.bid.findUnique({
        where: {
          bidderId_idempotencyKey: {
            bidderId: userId,
            idempotencyKey: key,
          },
        },
        select: { id: true },
      });
      if (existing) return { kind: "duplicate", bidId: existing.id } satisfies TxOutcome;

      const rows = await tx.$queryRaw<LockedAuction[]>`
        SELECT id, title, "sellerId", "startsAt", "endsAt", status,
               "currentPrice", "minIncrement", version,
               "extensionThresholdSeconds", "extensionSeconds", "closeJobId"
        FROM "Auction"
        WHERE id = ${auctionId}
        FOR UPDATE
      `;
      const auction = rows[0];
      if (!auction) throw errors.notFound("Auction not found");

      if (expectedVersion !== undefined && expectedVersion !== auction.version) {
        return {
          kind: "stale",
          currentVersion: auction.version,
        } satisfies TxOutcome;
      }

      const now = new Date();
      if (auction.status === AuctionStatus.CANCELLED || now < auction.startsAt) {
        throw errors.auctionNotLive();
      }
      if (auction.status === AuctionStatus.ENDED || now >= auction.endsAt) {
        throw errors.auctionEnded();
      }
      if (auction.sellerId === userId) throw errors.selfBid();

      const minimum = auction.currentPrice + auction.minIncrement;
      if (amount < minimum) {
        throw errors.bidTooLow({
          amount,
          minimumBid: minimum,
          currentPrice: auction.currentPrice,
          minIncrement: auction.minIncrement,
        });
      }

      const bidder = await tx.user.findUnique({
        where: { id: userId },
        select: { credits: true, displayName: true },
      });
      if (!bidder) throw errors.unauthorized();
      if (bidder.credits < amount) {
        throw errors.insufficientCredits({ credits: bidder.credits, amount });
      }

      const newVersion = auction.version + 1;
      const withinThreshold =
        auction.extensionThresholdSeconds > 0 &&
        now.getTime() >=
          auction.endsAt.getTime() - auction.extensionThresholdSeconds * 1000;
      const extended = withinThreshold && auction.extensionSeconds > 0;
      const newEndsAt = extended
        ? new Date(
            Math.max(auction.endsAt.getTime(), now.getTime()) +
              auction.extensionSeconds * 1000,
          )
        : auction.endsAt;
      const newCloseJobId = extended
        ? buildCloseJobId(auctionId, newEndsAt)
        : auction.closeJobId;

      const previousWinner = await tx.bid.findFirst({
        where: { auctionId, status: AuctionStatus_BID_WINNING },
        orderBy: { sequence: "desc" },
        select: { id: true, bidderId: true },
      });

      await tx.bid.updateMany({
        where: { auctionId, status: AuctionStatus_BID_WINNING },
        data: { status: "OUTBID" },
      });

      const bid = await tx.bid.create({
        data: {
          auctionId,
          bidderId: userId,
          amount,
          sequence: newVersion,
          status: "WINNING",
          idempotencyKey: key,
          extended,
        },
      });

      await tx.auction.update({
        where: { id: auctionId },
        data: {
          currentPrice: amount,
          version: { increment: 1 },
          ...(extended
            ? { endsAt: newEndsAt, closeJobId: newCloseJobId }
            : {}),
        },
      });

      await tx.activity.create({
        data: {
          auctionId,
          type: "BID_PLACED",
          payload: {
            bidId: bid.id,
            bidderId: userId,
            amount,
            sequence: bid.sequence,
            version: newVersion,
          },
        },
      });

      if (extended) {
        await tx.activity.create({
          data: {
            auctionId,
            type: "AUCTION_EXTENDED",
            payload: {
              bidId: bid.id,
              previousEndsAt: auction.endsAt.toISOString(),
              endsAt: newEndsAt.toISOString(),
              version: newVersion,
            },
          },
        });
      }

      let notificationId: string | null = null;
      let outbidUserId: string | null = null;
      if (previousWinner && previousWinner.bidderId !== userId) {
        outbidUserId = previousWinner.bidderId;
        const notification = await tx.notification.create({
          data: {
            userId: outbidUserId,
            type: "OUTBID",
            title: "You've been outbid",
            body: `${bidder.displayName} bid ${amount} credits on ${auction.title}.`,
            auctionId,
          },
        });
        notificationId = notification.id;
      }

      return {
        kind: "ok",
        bidId: bid.id,
        extended,
        newEndsAt: extended ? newEndsAt.toISOString() : null,
        version: newVersion,
        closeJobId: newCloseJobId,
        previousCloseJobId: auction.closeJobId,
        notificationId,
        outbidUserId,
      } satisfies TxOutcome;
    });
  } catch (error) {
    if (
      error instanceof AppError &&
      error.code === "BID_TOO_LOW" &&
      error.auction === null
    ) {
      await invalidateAuction(auctionId);
      error.auction = await getAuctionDetail(auctionId);
    }
    if (isPrismaKnownError(error, "P2002")) {
      // Two identical keys raced past the pre-flight check. The unique index
      // lets exactly one insert win; everyone else replays the stored bid.
      const existing = await prisma.bid.findUnique({
        where: {
          bidderId_idempotencyKey: {
            bidderId: userId,
            idempotencyKey: key,
          },
        },
        include: { bidder: { select: { id: true, displayName: true } } },
      });
      if (existing) return duplicateResult(existing, auctionId, amount, key, userId);
    }
    throw error;
  }

  if (outcome.kind === "stale") {
    await invalidateAuction(auctionId);
    throw errors.stale(
      "Auction changed while the bid was being placed",
      {
        expectedVersion,
        currentVersion: outcome.currentVersion,
      },
      await getAuctionDetail(auctionId),
    );
  }

  if (outcome.kind === "duplicate") {
    const existing = await prisma.bid.findUnique({
      where: { id: outcome.bidId },
      include: { bidder: { select: { id: true, displayName: true } } },
    });
    if (!existing) throw errors.notFound("Bid not found");
    return duplicateResult(existing, auctionId, amount, key, userId);
  }

  const [storedBid, detail, watchers] = await Promise.all([
    prisma.bid.findUnique({
      where: { id: outcome.bidId },
      include: { bidder: { select: { id: true, displayName: true } } },
    }),
    (async () => {
      await invalidateAuction(auctionId);
      return getAuctionDetail(auctionId);
    })(),
    watcherCount(auctionId),
  ]);
  if (!storedBid) throw errors.notFound("Bid not found");

  const result: PlaceBidResult = {
    bid: serializeBid(storedBid),
    auction: detail,
    duplicate: false,
    extended: outcome.extended,
  };
  await setIdempotentResult(userId, key, result);

  if (outcome.extended && outcome.newEndsAt) {
    scheduleClose(
      auctionId,
      new Date(outcome.newEndsAt),
      outcome.previousCloseJobId,
    ).catch((error: unknown) => {
      console.error("[flashbid] Failed to reschedule auction close", error);
    });
  }

  emitAuctionEvent(auctionId, "bid:placed", {
    auctionId,
    bid: result.bid,
    auction: detail,
    watcherCount: watchers,
  });
  if (outcome.extended && outcome.newEndsAt) {
    emitAuctionEvent(auctionId, "auction:extended", {
      auctionId,
      endsAt: outcome.newEndsAt,
      version: outcome.version,
    });
  }
  if (outcome.notificationId && outcome.outbidUserId) {
    const notification = await prisma.notification.findUnique({
      where: { id: outcome.notificationId },
    });
    if (notification) {
      emitNotification(
        outcome.outbidUserId,
        serializeNotification(notification),
      );
    }
  }

  return result;
}

async function duplicateResult(
  stored: StoredBid,
  auctionId: string,
  amount: number,
  key: string,
  userId: string,
): Promise<PlaceBidResult> {
  assertSameIntent({ bid: serializeBid(stored) }, auctionId, amount);

  const detail = await getAuctionDetail(stored.auctionId);
  const result: PlaceBidResult = {
    bid: serializeBid(stored),
    auction: detail,
    duplicate: true,
    extended: stored.extended,
  };
  await setIdempotentResult(userId, key, result);
  return result;
}

function assertSameIntent(
  result: Pick<PlaceBidResult, "bid">,
  auctionId: string,
  amount: number,
): void {
  if (result.bid.auctionId !== auctionId || result.bid.amount !== amount) {
    throw errors.idempotencyConflict();
  }
}

// Prisma's AuctionStatus and BidStatus are distinct enums; this keeps the bid
// status literal explicit without weakening types to `any`.
const AuctionStatus_BID_WINNING = "WINNING" as const;
