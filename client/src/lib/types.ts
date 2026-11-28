/** Types mirror the v1 API contract in /docs/API.md exactly. */

export type User = {
  id: string;
  email: string;
  displayName: string;
  credits: number;
  createdAt: string;
};

export type AuctionStatus = "LIVE" | "ENDED" | "CANCELLED";

export type AuctionParty = { id: string; displayName: string };

export type AuctionSummary = {
  id: string;
  title: string;
  imageUrl: string | null;
  startingPrice: number;
  currentPrice: number;
  minIncrement: number;
  startsAt: string;
  endsAt: string;
  status: AuctionStatus;
  bidCount: number;
  watcherCount: number;
  version: number;
  leader: AuctionParty | null;
  seller: AuctionParty;
};

export type AuctionDetail = AuctionSummary & {
  description: string;
  extensionThresholdSeconds: number;
  extensionSeconds: number;
  winner: AuctionParty | null;
  createdAt: string;
};

export type Bid = {
  id: string;
  auctionId: string;
  bidder: AuctionParty;
  amount: number;
  sequence: number;
  status: "WINNING" | "OUTBID";
  createdAt: string;
};

export type BidWithAuction = Bid & { auction: AuctionSummary };

export type ActivityEvent = {
  id: string;
  auctionId: string;
  type: "AUCTION_CREATED" | "BID_PLACED" | "AUCTION_EXTENDED" | "AUCTION_ENDED";
  payload: Record<string, unknown>;
  createdAt: string;
};

export type Notification = {
  id: string;
  type: "OUTBID" | "WON" | "LOST" | "AUCTION_ENDED";
  title: string;
  body: string;
  auctionId: string;
  readAt: string | null;
  createdAt: string;
};

export type StatusFilter = "LIVE" | "ENDED" | "ALL";

export type AuctionsResponse = {
  items: AuctionSummary[];
  total: number;
  page: number;
  limit: number;
};

export type BidsResponse = { items: Bid[]; nextCursor: string | null };
export type ActivityResponse = {
  items: ActivityEvent[];
  nextCursor: string | null;
};
export type NotificationsResponse = {
  items: Notification[];
  unreadCount: number;
};

export type CreateAuctionInput = {
  title: string;
  description: string;
  imageUrl?: string;
  startingPrice: number;
  minIncrement: number;
  durationSeconds: number;
  extensionThresholdSeconds?: number;
  extensionSeconds?: number;
};

export type PlaceBidInput = {
  amount: number;
  expectedVersion?: number;
};

export type PlaceBidResponse = {
  bid: Bid;
  auction: AuctionDetail;
  duplicate: boolean;
  extended: boolean;
};

export type ApiErrorInfo = {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  auction?: AuctionDetail | null;
};
