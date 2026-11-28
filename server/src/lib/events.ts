import type { Server as SocketServer } from "socket.io";
import type { AuctionDetailDTO, NotificationDTO } from "../types.js";

let io: SocketServer | null = null;

export function setIo(server: SocketServer): void {
  io = server;
}

export function getIo(): SocketServer | null {
  return io;
}

function emit(room: string, event: string, payload: unknown): void {
  io?.to(room).emit(event, payload);
}

export function emitAuctionEvent(
  auctionId: string,
  event:
    | "bid:placed"
    | "auction:extended"
    | "auction:ended"
    | "presence:update",
  payload: Record<string, unknown>,
): void {
  emit(`auction:${auctionId}`, event, payload);
  if (event !== "presence:update") {
    emit("auctions:feed", event, payload);
  }
}

export function emitAuctionCreated(auction: AuctionDetailDTO): void {
  emit("auctions:feed", "auction:created", { auction });
}

export function emitNotification(
  userId: string,
  notification: NotificationDTO,
): void {
  emit(`user:${userId}`, "notification:new", { notification });
}
