import type { ActivityType, BidStatus, NotificationType } from "@prisma/client";
import type {
  ActivityDTO,
  AuctionDetailDTO,
  AuctionSummaryDTO,
  BidDTO,
  NotificationDTO,
  PersonDTO,
  UserDTO,
} from "../types.js";

type UserRow = {
  id: string;
  email: string;
  displayName: string;
  credits: number;
  createdAt: Date;
};

type PersonRow = { id: string; displayName: string };

type AuctionRow = {
  id: string;
  title: string;
  imageUrl: string | null;
  startingPrice: number;
  currentPrice: number;
  minIncrement: number;
  startsAt: Date;
  endsAt: Date;
  status: "LIVE" | "ENDED" | "CANCELLED";
  version: number;
  seller: PersonRow;
  _count: { bids: number };
  leader?: PersonRow | null;
};

type DetailAuctionRow = AuctionRow & {
  description: string;
  extensionThresholdSeconds: number;
  extensionSeconds: number;
  winner: PersonRow | null;
  createdAt: Date;
};

type BidRow = {
  id: string;
  auctionId: string;
  amount: number;
  sequence: number;
  status: BidStatus;
  createdAt: Date;
  bidder: PersonRow;
};

type ActivityRow = {
  id: string;
  auctionId: string;
  type: ActivityType;
  payload: unknown;
  createdAt: Date;
};

type NotificationRow = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  auctionId: string;
  readAt: Date | null;
  createdAt: Date;
};

export function person(row: PersonRow): PersonDTO {
  return { id: row.id, displayName: row.displayName };
}

export function user(row: UserRow): UserDTO {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    credits: row.credits,
    createdAt: row.createdAt.toISOString(),
  };
}

export function auctionSummary(
  row: AuctionRow,
  watchers: number,
): AuctionSummaryDTO {
  return {
    id: row.id,
    title: row.title,
    imageUrl: row.imageUrl,
    startingPrice: row.startingPrice,
    currentPrice: row.currentPrice,
    minIncrement: row.minIncrement,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status,
    bidCount: row._count.bids,
    watcherCount: watchers,
    version: row.version,
    leader: row.leader ? person(row.leader) : null,
    seller: person(row.seller),
  };
}

export function auctionDetail(
  row: DetailAuctionRow,
  watchers: number,
): AuctionDetailDTO {
  return {
    ...auctionSummary(row, watchers),
    description: row.description,
    extensionThresholdSeconds: row.extensionThresholdSeconds,
    extensionSeconds: row.extensionSeconds,
    winner: row.winner ? person(row.winner) : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function bid(row: BidRow): BidDTO {
  return {
    id: row.id,
    auctionId: row.auctionId,
    bidder: person(row.bidder),
    amount: row.amount,
    sequence: row.sequence,
    status: row.status === "WINNING" ? "WINNING" : "OUTBID",
    createdAt: row.createdAt.toISOString(),
  };
}

export function activity(row: ActivityRow): ActivityDTO {
  return {
    id: row.id,
    auctionId: row.auctionId,
    type: row.type,
    payload:
      typeof row.payload === "object" && row.payload !== null
        ? (row.payload as Record<string, unknown>)
        : {},
    createdAt: row.createdAt.toISOString(),
  };
}

export function notification(row: NotificationRow): NotificationDTO {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    auctionId: row.auctionId,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
