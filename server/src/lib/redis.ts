import Redis from "ioredis";
import { config } from "../config.js";

const base = {
  retryStrategy: (times: number) => Math.min(times * 100, 2000),
};

// Cache, idempotency and rate-limit commands.
export const redis = new Redis(config.redisUrl, {
  ...base,
  maxRetriesPerRequest: 2,
});

// Socket.IO adapter requires dedicated pub/sub clients.
export const redisPub = new Redis(config.redisUrl, {
  ...base,
  maxRetriesPerRequest: null,
});
export const redisSub = new Redis(config.redisUrl, {
  ...base,
  maxRetriesPerRequest: null,
});

// BullMQ requires clients with maxRetriesPerRequest disabled.
export const bullQueueConnection = new Redis(config.redisUrl, {
  ...base,
  maxRetriesPerRequest: null,
});
export const bullWorkerConnection = new Redis(config.redisUrl, {
  ...base,
  maxRetriesPerRequest: null,
});

export async function closeRedis(): Promise<void> {
  await Promise.allSettled([
    redis.quit(),
    redisPub.quit(),
    redisSub.quit(),
    bullQueueConnection.quit(),
    bullWorkerConnection.quit(),
  ]);
}
