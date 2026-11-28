import type { AuctionDetail, AuctionSummary, Bid, Notification } from "./types";

/** Typed Socket.IO contract from /docs/API.md. */
export type ServerEvents = {
  "bid:placed": {
    auctionId: string;
    bid: Bid;
    auction: AuctionDetail;
    watcherCount: number;
  };
  "auction:extended": {
    auctionId: string;
    endsAt: string;
    version: number;
  };
  "auction:ended": {
    auctionId: string;
    winner: { id: string; displayName: string } | null;
    finalPrice: number;
    version: number;
  };
  "auction:created": { auction: AuctionSummary };
  "presence:update": { auctionId: string; watcherCount: number };
  "notification:new": { notification: Notification };
};

export type ClientEvents = {
  "auction:watch": [
    auctionId: string,
    ack?: (result: { ok: boolean; watcherCount: number }) => void,
  ];
  "auction:unwatch": [
    auctionId: string,
    ack?: (result?: { ok: boolean }) => void,
  ];
};

export const serverEventNames = Object.keys({
  "bid:placed": null,
  "auction:extended": null,
  "auction:ended": null,
  "auction:created": null,
  "presence:update": null,
  "notification:new": null,
} satisfies Record<keyof ServerEvents, null>) as (keyof ServerEvents)[];
