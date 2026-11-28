import { redis } from "../lib/redis.js";

const watcherKey = (auctionId: string) => `flashbid:watchers:${auctionId}`;

export async function watchAuction(
  auctionId: string,
  userId: string,
): Promise<number> {
  await redis.sadd(watcherKey(auctionId), userId);
  return redis.scard(watcherKey(auctionId));
}

export async function unwatchAuction(
  auctionId: string,
  userId: string,
): Promise<number> {
  await redis.srem(watcherKey(auctionId), userId);
  return redis.scard(watcherKey(auctionId));
}

export async function watcherCount(auctionId: string): Promise<number> {
  return redis.scard(watcherKey(auctionId));
}

export async function removeWatchers(auctionId: string): Promise<void> {
  await redis.del(watcherKey(auctionId));
}
