import { config } from "./config.js";
import { createApp } from "./app.js";
import { setIo } from "./lib/events.js";
import { prisma } from "./lib/prisma.js";
import { closeRedis } from "./lib/redis.js";
import { createSocketServer } from "./lib/socket.js";
import { startWorkers } from "./workers/index.js";

async function main(): Promise<void> {
  const app = createApp();
  const { httpServer, io } = createSocketServer(app);
  setIo(io);

  const workers = await startWorkers();

  httpServer.listen(config.port, () => {
    console.log(
      `[flashbid] API + Socket.IO listening on http://localhost:${config.port}`,
    );
  });

  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    console.log(`[flashbid] ${signal} received, shutting down gracefully`);
    httpServer.close();
    io.close();
    await workers.stop();
    await closeRedis();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error: unknown) => {
  console.error("[flashbid] Failed to start:", error);
  process.exit(1);
});
