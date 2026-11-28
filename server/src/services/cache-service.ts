import { config } from "../config.js";
import { errors } from "../lib/errors.js";
import { redis } from "../lib/redis.js";
import type { AuctionDetailDTO, PlaceBidResult } from "../types.js";

const auctionKey = (id: string) => `flashbid:auction:${id}`;
const idempotencyKey = (userId: string, key: string) =>
  `flashbid:idem:${userId}:${key}`;
const rateLimitKey = (userId: string, auctionId: string) =>
  `flashbid:ratelimit:bid:${userId}:${auctionId}`;

// Atomic sliding-window limiter: INCR + EXPIRE in one Lua round trip.
const rateLimitScript = `
local current = redis.call('INCR', KEYS[1])
if current == 1 or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return current
`;

export async function getCachedAuction(
  id: string,
): Promise<AuctionDetailDTO | null> {
  const raw = await redis.get(auctionKey(id));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuctionDetailDTO;
  } catch {
    await redis.del(auctionKey(id));
    return null;
  }
}

export async function setCachedAuction(auction: AuctionDetailDTO): Promise<void> {
  await redis.set(
    auctionKey(auction.id),
    JSON.stringify(auction),
    "EX",
    config.auctionCacheTtlSeconds,
  );
}

export async function invalidateAuction(id: string): Promise<void> {
  await redis.del(auctionKey(id));
}

export async function getIdempotentResult(
  userId: string,
  key: string,
): Promise<PlaceBidResult | null> {
  const raw = await redis.get(idempotencyKey(userId, key));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PlaceBidResult;
  } catch {
    await redis.del(idempotencyKey(userId, key));
    return null;
  }
}

export async function setIdempotentResult(
  userId: string,
  key: string,
  result: PlaceBidResult,
): Promise<void> {
  await redis.set(
    idempotencyKey(userId, key),
    JSON.stringify(result),
    "EX",
    config.idempotencyTtlSeconds,
  );
}

export async function enforceBidRateLimit(
  userId: string,
  auctionId: string,
): Promise<void> {
  const count = (await redis.eval(
    rateLimitScript,
    1,
    rateLimitKey(userId, auctionId),
    String(config.bidRateWindowSeconds * 1000),
  )) as number;

  if (count > config.bidRateLimit) {
    throw errors.rateLimited({
      limit: config.bidRateLimit,
      windowSeconds: config.bidRateWindowSeconds,
    });
  }
}
