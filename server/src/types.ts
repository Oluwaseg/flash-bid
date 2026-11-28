export type AuctionStatusValue = "LIVE" | "ENDED" | "CANCELLED";
export type BidStatusValue = "WINNING" | "OUTBID";
export type ActivityTypeValue =
  | "AUCTION_CREATED"
  | "BID_PLACED"
  | "AUCTION_EXTENDED"
  | "AUCTION_ENDED";
export type NotificationTypeValue = "OUTBID" | "WON" | "LOST" | "AUCTION_ENDED";

export type UserDTO = {
  id: string;
  email: string;
  displayName: string;
  credits: number;
  createdAt: string;
};

export type PersonDTO = { id: string; displayName: string };

export type AuctionSummaryDTO = {
  id: string;
  title: string;
  imageUrl: string | null;
  startingPrice: number;
  currentPrice: number;
  minIncrement: number;
  startsAt: string;
  endsAt: string;
  status: AuctionStatusValue;
  bidCount: number;
  watcherCount: number;
  version: number;
  leader: PersonDTO | null;
  seller: PersonDTO;
};

export type AuctionDetailDTO = AuctionSummaryDTO & {
  description: string;
  extensionThresholdSeconds: number;
  extensionSeconds: number;
  winner: PersonDTO | null;
  createdAt: string;
};

export type BidDTO = {
  id: string;
  auctionId: string;
  bidder: PersonDTO;
  amount: number;
  sequence: number;
  status: BidStatusValue;
  createdAt: string;
};

export type ActivityDTO = {
  id: string;
  auctionId: string;
  type: ActivityTypeValue;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type NotificationDTO = {
  id: string;
  type: NotificationTypeValue;
  title: string;
  body: string;
  auctionId: string;
  readAt: string | null;
  createdAt: string;
};

export type PlaceBidResult = {
  bid: BidDTO;
  auction: AuctionDetailDTO;
  duplicate: boolean;
  extended: boolean;
};
