import { Worker } from "bullmq";
import { config } from "../config.js";
import { bullWorkerConnection } from "../lib/redis.js";
import { closeQueueName, scheduleAllOpenAuctions } from "../services/queue-service.js";
import { closeAuction, sweepDueAuctions } from "./close-auction.js";

export type WorkerHandle = {
  worker: Worker;
  stop: () => Promise<void>;
};

export async function startWorkers(): Promise<WorkerHandle> {
  const worker = new Worker(
    closeQueueName,
    async (job) => {
      if (job.name === "close-auction") {
        const auctionId = job.data?.auctionId;
        if (typeof auctionId === "string") {
          await closeAuction(auctionId);
        }
      }
    },
    { connection: bullWorkerConnection, concurrency: 10 },
  );

  worker.on("failed", (job, error) => {
    console.error(`[flashbid] close job ${job?.id ?? "?"} failed:`, error);
  });

  // Safety net: if a delayed job is ever lost, this sweep closes any LIVE
  // auction whose end time has already passed.
  const timer = setInterval(() => {
    sweepDueAuctions().catch((error: unknown) => {
      console.error("[flashbid] auction close sweep failed:", error);
    });
  }, config.closeSweepIntervalMs);
  timer.unref();

  await scheduleAllOpenAuctions();
  await sweepDueAuctions();

  return {
    worker,
    stop: async () => {
      clearInterval(timer);
      await worker.close();
    },
  };
}
