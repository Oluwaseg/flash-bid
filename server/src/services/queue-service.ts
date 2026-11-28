import { Queue } from "bullmq";
import { prisma } from "../lib/prisma.js";
import { bullQueueConnection } from "../lib/redis.js";

export const closeQueueName = "auction-close";

export const closeQueue = new Queue(closeQueueName, {
  connection: bullQueueConnection,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: true,
    removeOnFail: false,
  },
});

export function buildCloseJobId(auctionId: string, endsAt: Date): string {
  return `close:${auctionId}:${endsAt.getTime()}`;
}

/**
 * Schedules (or re-schedules after an anti-sniping extension) the delayed
 * close job. The job id encodes endsAt, so an extension creates a new job and
 * the obsolete one is removed.
 */
export async function scheduleClose(
  auctionId: string,
  endsAt: Date,
  previousJobId?: string | null,
): Promise<void> {
  const jobId = buildCloseJobId(auctionId, endsAt);
  const delay = Math.max(0, endsAt.getTime() - Date.now());

  await closeQueue.add(
    "close-auction",
    { auctionId },
    { jobId, delay },
  );

  if (previousJobId && previousJobId !== jobId) {
    try {
      await closeQueue.remove(previousJobId);
    } catch {
      // The old job may already have been picked up or removed; the worker
      // re-checks endsAt under the auction row lock before closing anyway.
    }
  }
}

export async function scheduleAllOpenAuctions(): Promise<number> {
  const auctions = await prisma.auction.findMany({
    where: { status: "LIVE" },
    select: { id: true, endsAt: true, closeJobId: true },
  });

  for (const auction of auctions) {
    await scheduleClose(auction.id, auction.endsAt, auction.closeJobId);
  }
  return auctions.length;
}
