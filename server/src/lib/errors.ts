import type { AuctionDetailDTO } from "../types.js";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "STALE_STATE"
  | "AUCTION_NOT_LIVE"
  | "AUCTION_ENDED"
  | "BID_TOO_LOW"
  | "INSUFFICIENT_CREDITS"
  | "RATE_LIMITED"
  | "SELF_BID"
  | "IDEMPOTENCY_CONFLICT"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: Record<string, unknown>;
  auction: AuctionDetailDTO | null;

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    details: Record<string, unknown> = {},
    auction: AuctionDetailDTO | null = null,
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.auction = auction;
  }
}

export const errors = {
  validation: (message: string, details: Record<string, unknown> = {}) =>
    new AppError(400, "VALIDATION_ERROR", message, details),
  unauthorized: (message = "Authentication required") =>
    new AppError(401, "UNAUTHORIZED", message),
  forbidden: (message = "Not allowed") => new AppError(403, "FORBIDDEN", message),
  notFound: (message = "Resource not found") =>
    new AppError(404, "NOT_FOUND", message),
  conflict: (message = "Conflict", details: Record<string, unknown> = {}) =>
    new AppError(409, "CONFLICT", message, details),
  stale: (
    message: string,
    details: Record<string, unknown>,
    auction: AuctionDetailDTO | null,
  ) => new AppError(409, "STALE_STATE", message, details, auction),
  auctionNotLive: (message = "Auction is not live") =>
    new AppError(409, "AUCTION_NOT_LIVE", message),
  auctionEnded: (message = "Auction has ended") =>
    new AppError(409, "AUCTION_ENDED", message),
  bidTooLow: (details: Record<string, unknown>) =>
    new AppError(409, "BID_TOO_LOW", "Bid is below the minimum accepted amount", details),
  insufficientCredits: (details: Record<string, unknown> = {}) =>
    new AppError(409, "INSUFFICIENT_CREDITS", "Insufficient credits", details),
  rateLimited: (details: Record<string, unknown> = {}) =>
    new AppError(429, "RATE_LIMITED", "Too many bids, please slow down", details),
  selfBid: () => new AppError(409, "SELF_BID", "You cannot bid on your own auction"),
  idempotencyConflict: (message = "Idempotency key was used for a different bid") =>
    new AppError(409, "IDEMPOTENCY_CONFLICT", message),
};

export function isPrismaKnownError(
  error: unknown,
  code: string,
): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { code?: unknown };
  return candidate.code === code;
}
