import { BidStatus, type Prisma } from "@prisma/client";
import { errors } from "../lib/errors.js";
import { emitAuctionCreated } from "../lib/events.js";
import { prisma } from "../lib/prisma.js";
import {
  activity as serializeActivity,
  auctionDetail as serializeDetail,
  auctionSummary as serializeSummary,
  bid as serializeBid,
} from "../lib/serializers.js";
import {
  getCachedAuction,
  invalidateAuction,
  setCachedAuction,
} from "./cache-service.js";
import { buildCloseJobId, scheduleClose } from "./queue-service.js";
import { watcherCount } from "./presence-service.js";
import type {
  ActivityDTO,
  AuctionDetailDTO,
  AuctionStatusValue,
  AuctionSummaryDTO,
  BidDTO,
} from "../types.js";

const personSelect = { id: true, displayName: true } as const;

export const auctionInclude = {
  seller: { select: personSelect },
  winner: { select: personSelect },
  bids: {
    where: { status: BidStatus.WINNING },
    orderBy: { sequence: "desc" as const },
    take: 1,
    select: { bidder: { select: personSelect } },
  },
  _count: { select: { bids: true } },
} satisfies Prisma.AuctionInclude;

export type CreateAuctionInput = {
  title: string;
  description: string;
  imageUrl?: string | null;
  startingPrice: number;
  minIncrement: number;
  durationSeconds: number;
  extensionThresholdSeconds?: number;
  extensionSeconds?: number;
};

export type ListAuctionsInput = {
  status: AuctionStatusValue | "ALL";
  q: string;
  page: number;
  limit: number;
};

export async function getAuctionDetail(id: string): Promise<AuctionDetailDTO> {
  const cached = await getCachedAuction(id);
  if (cached) return cached;

  const row = await prisma.auction.findUnique({
    where: { id },
    include: auctionInclude,
  });
  if (!row) throw errors.notFound("Auction not found");

  const detail = serializeDetail(
    {
      ...row,
      leader: row.bids[0]?.bidder ?? null,
    },
    await watcherCount(id),
  );
  await setCachedAuction(detail);
  return detail;
}

export async function listAuctions(
  input: ListAuctionsInput,
): Promise<{ items: AuctionSummaryDTO[]; total: number; page: number; limit: number }> {
  const where: Prisma.AuctionWhereInput = {};
  if (input.status !== "ALL") where.status = input.status;
  if (input.q) {
    where.OR = [
      { title: { contains: input.q, mode: "insensitive" } },
      { description: { contains: input.q, mode: "insensitive" } },
    ];
  }

  const [rows, total] = await Promise.all([
    prisma.auction.findMany({
      where,
      include: auctionInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (input.page - 1) * input.limit,
      take: input.limit,
    }),
    prisma.auction.count({ where }),
  ]);

  const items = await Promise.all(
    rows.map(async (row) =>
      serializeSummary(
        { ...row, leader: row.bids[0]?.bidder ?? null },
        await watcherCount(row.id),
      ),
    ),
  );

  return { items, total, page: input.page, limit: input.limit };
}

export async function createAuction(
  sellerId: string,
  input: CreateAuctionInput,
): Promise<AuctionDetailDTO> {
  const now = new Date();
  const endsAt = new Date(now.getTime() + input.durationSeconds * 1000);

  const auction = await prisma.auction.create({
    data: {
      sellerId,
      title: input.title,
      description: input.description,
      imageUrl: input.imageUrl ?? null,
      startingPrice: input.startingPrice,
      currentPrice: input.startingPrice,
      minIncrement: input.minIncrement,
      startsAt: now,
      endsAt,
      status: "LIVE",
      extensionThresholdSeconds: input.extensionThresholdSeconds ?? 30,
      extensionSeconds: input.extensionSeconds ?? 30,
      version: 0,
      activities: {
        create: {
          type: "AUCTION_CREATED",
          payload: { sellerId, title: input.title, endsAt: endsAt.toISOString() },
        },
      },
    },
  });

  // Persist the job id immediately so a later extension (or a server restart)
  // can cancel/reschedule exactly this job instead of leaving an orphan behind.
  await prisma.auction.update({
    where: { id: auction.id },
    data: { closeJobId: buildCloseJobId(auction.id, endsAt) },
  });
  await scheduleClose(auction.id, endsAt, null);
  await invalidateAuction(auction.id);
  const detail = await getAuctionDetail(auction.id);
  emitAuctionCreated(detail);
  return detail;
}

export async function listBids(
  auctionId: string,
  cursor: string | null,
  limit: number,
): Promise<{ items: BidDTO[]; nextCursor: string | null }> {
  await assertAuctionExists(auctionId);

  const after = cursor === null ? null : Number(cursor);
  if (cursor !== null && (!Number.isInteger(after) || (after ?? 0) <= 0)) {
    throw errors.validation("Invalid cursor");
  }

  const rows = await prisma.bid.findMany({
    where: {
      auctionId,
      ...(after !== null ? { sequence: { lt: after } } : {}),
    },
    include: { bidder: { select: personSelect } },
    orderBy: { sequence: "desc" },
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    items: page.map(serializeBid),
    nextCursor: hasMore ? String(page[page.length - 1]?.sequence ?? "") : null,
  };
}

export async function listActivity(
  auctionId: string,
  cursor: string | null,
  limit: number,
): Promise<{ items: ActivityDTO[]; nextCursor: string | null }> {
  await assertAuctionExists(auctionId);

  let since: Date | null = null;
  let sinceId: string | null = null;
  if (cursor) {
    const [timestamp, id] = cursor.split("|");
    if (!timestamp || !id || Number.isNaN(Date.parse(timestamp))) {
      throw errors.validation("Invalid cursor");
    }
    since = new Date(timestamp);
    sinceId = id;
  }

  const rows = await prisma.activity.findMany({
    where: {
      auctionId,
      ...(since
        ? {
            OR: [
              { createdAt: { lt: since } },
              { createdAt: since, id: { lt: sinceId ?? "" } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map(serializeActivity),
    nextCursor:
      hasMore && last
        ? `${last.createdAt.toISOString()}|${last.id}`
        : null,
  };
}

async function assertAuctionExists(auctionId: string): Promise<void> {
  const found = await prisma.auction.findUnique({
    where: { id: auctionId },
    select: { id: true },
  });
  if (!found) throw errors.notFound("Auction not found");
}
