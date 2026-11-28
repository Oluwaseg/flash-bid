import { createServer, type Server as HttpServer } from "node:http";
import { createAdapter } from "@socket.io/redis-adapter";
import { parse as parseCookie } from "cookie";
import { Server as SocketServer, type Socket } from "socket.io";
import type { Express } from "express";
import { config } from "../config.js";
import { emitAuctionEvent } from "./events.js";
import { prisma } from "./prisma.js";
import { redisPub, redisSub } from "./redis.js";
import { verifyToken } from "../services/auth-service.js";
import { unwatchAuction, watchAuction } from "../services/presence-service.js";

type SocketData = {
  userId?: string;
  watched: Set<string>;
};

type WatchAck = (response: { ok: boolean; watcherCount: number }) => void;

export function createSocketServer(app: Express): {
  httpServer: HttpServer;
  io: SocketServer;
} {
  const httpServer = createServer(app);
  const io = new SocketServer(httpServer, {
    cors: {
      origin: config.clientOrigins,
      credentials: true,
    },
  });

  io.adapter(createAdapter(redisPub, redisSub));

  io.use((socket: Socket<Record<string, never>, Record<string, never>, Record<string, never>, SocketData>, next) => {
    const cookies = parseCookie(socket.handshake.headers.cookie ?? "");
    const payload = verifyToken(cookies[config.cookieName]);
    if (payload) socket.data.userId = payload.sub;
    next();
  });

  io.on(
    "connection",
    (socket: Socket<Record<string, never>, Record<string, never>, Record<string, never>, SocketData>) => {
      socket.data.watched = new Set<string>();
      socket.join("auctions:feed");
      if (socket.data.userId) {
        socket.join(`user:${socket.data.userId}`);
      }

      socket.on(
        "auction:watch",
        async (auctionId: unknown, ack?: WatchAck) => {
          const respond: WatchAck =
            typeof ack === "function" ? ack : () => undefined;
          if (typeof auctionId !== "string" || auctionId.length === 0) {
            respond({ ok: false, watcherCount: 0 });
            return;
          }

          try {
            const auction = await prisma.auction.findUnique({
              where: { id: auctionId },
              select: { id: true },
            });
            if (!auction) {
              respond({ ok: false, watcherCount: 0 });
              return;
            }
            const viewer = socket.data.userId ?? `anon:${socket.id}`;
            const count = await watchAuction(auctionId, viewer);
            socket.data.watched.add(auctionId);
            await socket.join(`auction:${auctionId}`);
            emitAuctionEvent(auctionId, "presence:update", {
              auctionId,
              watcherCount: count,
            });
            respond({ ok: true, watcherCount: count });
          } catch (error) {
            console.error("[flashbid] auction:watch failed", error);
            respond({ ok: false, watcherCount: 0 });
          }
        },
      );

      socket.on(
        "auction:unwatch",
        async (auctionId: unknown, ack?: WatchAck) => {
          const respond: WatchAck =
            typeof ack === "function" ? ack : () => undefined;
          if (typeof auctionId !== "string" || auctionId.length === 0) {
            respond({ ok: false, watcherCount: 0 });
            return;
          }

          try {
            const viewer = socket.data.userId ?? `anon:${socket.id}`;
            const count = await unwatchAuction(auctionId, viewer);
            socket.data.watched.delete(auctionId);
            await socket.leave(`auction:${auctionId}`);
            emitAuctionEvent(auctionId, "presence:update", {
              auctionId,
              watcherCount: count,
            });
            respond({ ok: true, watcherCount: count });
          } catch (error) {
            console.error("[flashbid] auction:unwatch failed", error);
            respond({ ok: false, watcherCount: 0 });
          }
        },
      );

      socket.on("disconnect", () => {
        for (const auctionId of socket.data.watched) {
          const viewer = socket.data.userId ?? `anon:${socket.id}`;
          unwatchAuction(auctionId, viewer)
            .then((count) => {
              emitAuctionEvent(auctionId, "presence:update", {
                auctionId,
                watcherCount: count,
              });
            })
            .catch((error: unknown) => {
              console.error("[flashbid] disconnect cleanup failed", error);
            });
        }
        socket.data.watched.clear();
      });
    },
  );

  return { httpServer, io };
}
