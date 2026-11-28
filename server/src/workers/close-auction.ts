import { AuctionStatus } from "@prisma/client";
import { config } from "../config.js";
import {
  emitAuctionEvent,
  emitNotification,
} from "../lib/events.js";
import { prisma } from "../lib/prisma.js";
import {
  notification as serializeNotification,
  person,
} from "../lib/serializers.js";
import { invalidateAuction } from "../services/cache-service.js";
import { scheduleClose } from "../services/queue-service.js";
import type { NotificationDTO, PersonDTO } from "../types.js";

type LockedAuction = {
  id: string;
  title: string;
  status: AuctionStatus;
  endsAt: Date;
  currentPrice: number;
  version: number;
  closeJobId: string | null;
};

type CloseOutcome =
  | { kind: "missing" | "skipped" }
  | { kind: "rescheduled"; endsAt: Date; closeJobId: string | null }
  | {
      kind: "closed";
      auctionId: string;
      winner: PersonDTO | null;
      finalPrice: number;
      version: number;
      notifications: Array<{ userId: string; notification: NotificationDTO }>;
    };

/**
 * Closes an auction only after taking the same row lock used by bidders and
 * re-checking endsAt. This makes an in-flight bid and a close job mutually
 * exclusive, and makes the job safe to retry.
 */
export async function closeAuction(auctionId: string): Promise<CloseOutcome> {
  const outcome = await prisma.$transaction(async (tx): Promise<CloseOutcome> => {
    const rows = await tx.$queryRaw<LockedAuction[]>`
      SELECT id, title, status, "endsAt", "currentPrice", version, "closeJobId"
      FROM "Auction"
      WHERE id = ${auctionId}
      FOR UPDATE
    `;
    const auction = rows[0];
    if (!auction) return { kind: "missing" };
    if (auction.status !== AuctionStatus.LIVE) return { kind: "skipped" };

    const now = new Date();
    if (now < auction.endsAt) {
      // An old job is firing after an extension. Re-arm with the current end.
      return {
        kind: "rescheduled",
        endsAt: auction.endsAt,
        closeJobId: auction.closeJobId,
      };
    }

    const winningBid = await tx.bid.findFirst({
      where: { auctionId, status: "WINNING" },
      orderBy: { sequence: "desc" },
      select: { id: true, bidderId: true, amount: true },
    });
    const winnerUser = winningBid
      ? await tx.user.findUnique({
          where: { id: winningBid.bidderId },
          select: { id: true, displayName: true },
        })
      : null;

    await tx.auction.update({
      where: { id: auctionId },
      data: {
        status: "ENDED",
        winnerId: winningBid?.bidderId ?? null,
        closeJobId: null,
      },
    });

    await tx.activity.create({
      data: {
        auctionId,
        type: "AUCTION_ENDED",
        payload: {
          winnerId: winningBid?.bidderId ?? null,
          finalPrice: auction.currentPrice,
          version: auction.version,
          endedAt: now.toISOString(),
        },
      },
    });

    const notifications: Array<{
      userId: string;
      notification: NotificationDTO;
    }> = [];

    if (winningBid && winnerUser) {
      const won = await tx.notification.create({
        data: {
          userId: winnerUser.id,
          type: "WON",
          title: "You won the auction!",
          body: `You won "${auction.title}" for ${winningBid.amount} credits.`,
          auctionId,
        },
      });
      notifications.push({
        userId: winnerUser.id,
        notification: serializeNotification(won),
      });
    }

    const otherBidders = await tx.bid.findMany({
      where: {
        auctionId,
        ...(winningBid ? { bidderId: { not: winningBid.bidderId } } : {}),
      },
      distinct: ["bidderId"],
      select: { bidderId: true },
    });
    for (const other of otherBidders) {
      const lost = await tx.notification.create({
        data: {
          userId: other.bidderId,
          type: "LOST",
          title: "Auction ended",
          body: `You didn't win "${auction.title}". Better luck next time!`,
          auctionId,
        },
      });
      notifications.push({
        userId: other.bidderId,
        notification: serializeNotification(lost),
      });
    }

    return {
      kind: "closed",
      auctionId,
      winner: winnerUser ? person(winnerUser) : null,
      finalPrice: auction.currentPrice,
      version: auction.version,
      notifications,
    };
  });

  if (outcome.kind === "rescheduled") {
    await scheduleClose(auctionId, outcome.endsAt, outcome.closeJobId);
    return outcome;
  }

  if (outcome.kind === "closed") {
    await invalidateAuction(auctionId);
    emitAuctionEvent(auctionId, "auction:ended", {
      auctionId,
      winner: outcome.winner,
      finalPrice: outcome.finalPrice,
      version: outcome.version,
    });
    for (const item of outcome.notifications) {
      emitNotification(item.userId, item.notification);
    }
  }

  return outcome;
}

export async function sweepDueAuctions(): Promise<number> {
  const due = await prisma.auction.findMany({
    where: { status: "LIVE", endsAt: { lte: new Date() } },
    select: { id: true },
  });
  for (const auction of due) {
    await closeAuction(auction.id);
  }
  return due.length;
}
