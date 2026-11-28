"use client";

import { Crown, Eye, Gavel, Timer, Users } from "lucide-react";
import Link from "next/link";
import { formatCredits } from "@/lib/format";
import type { AuctionSummary } from "@/lib/types";
import { Countdown } from "./countdown";

export function StatusBadge({ status }: { status: AuctionSummary["status"] }) {
  const style =
    status === "LIVE"
      ? "border-accent bg-accent-soft text-accent"
      : status === "ENDED"
        ? "border-line bg-raised text-ink-soft"
        : "border-danger bg-danger-soft text-danger";

  return (
    <span className={`pill ${style}`}>
      {status === "LIVE" && (
        <span
          className="size-1.5 animate-pulse rounded-full bg-accent"
          aria-hidden
        />
      )}
      {status}
    </span>
  );
}

export function AuctionCard({ auction }: { auction: AuctionSummary }) {
  const live = auction.status === "LIVE";

  return (
    <Link
      href={`/auctions/${auction.id}`}
      className="panel panel-hover group flex flex-col overflow-hidden"
    >
      <div className="relative aspect-16/10 overflow-hidden bg-surface-2">
        {auction.imageUrl ? (
          // Remote URLs are user-supplied, so avoid build-time image host configuration.
          // biome-ignore lint/performance/noImgElement: arbitrary remote hosts are supplied by the API
          <img
            src={auction.imageUrl}
            alt=""
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="art-placeholder grid size-full place-items-center">
            <Gavel
              className="size-12 text-accent/25"
              strokeWidth={1.3}
              aria-hidden
            />
          </div>
        )}
        <div className="absolute top-3 left-3">
          <StatusBadge status={auction.status} />
        </div>
        <div className="absolute right-3 bottom-3 rounded-lg border border-line bg-surface/85 px-2.5 py-1.5 backdrop-blur-md">
          <Countdown endsAt={auction.endsAt} className="text-xs font-bold" />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4">
        <div>
          <h3 className="line-clamp-1 font-display text-xl text-ink transition-colors group-hover:text-accent">
            {auction.title}
          </h3>
          <p className="mt-1 line-clamp-1 text-xs text-subtle">
            Sold by {auction.seller.displayName}
          </p>
        </div>

        <div className="mt-auto grid grid-cols-3 gap-2 border-y border-line py-3 text-center">
          <div>
            <p className="text-[9px] font-bold tracking-widest text-subtle uppercase">
              Price
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-accent">
              {formatCredits(auction.currentPrice)}
            </p>
          </div>
          <div className="border-x border-line">
            <p className="text-[9px] font-bold tracking-widest text-subtle uppercase">
              Bids
            </p>
            <p className="mt-0.5 flex items-center justify-center gap-1 font-mono text-sm font-bold text-ink">
              <Gavel className="size-3 text-subtle" aria-hidden />
              {auction.bidCount}
            </p>
          </div>
          <div>
            <p className="text-[9px] font-bold tracking-widest text-subtle uppercase">
              Watching
            </p>
            <p className="mt-0.5 flex items-center justify-center gap-1 font-mono text-sm font-bold text-ink">
              <Eye className="size-3 text-subtle" aria-hidden />
              {auction.watcherCount}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="flex min-w-0 items-center gap-1.5 text-muted">
            {auction.leader ? (
              <>
                <Crown className="size-3.5 shrink-0 text-warm" aria-hidden />
                <span className="truncate">{auction.leader.displayName}</span>
              </>
            ) : (
              <>
                <Users className="size-3.5 shrink-0" aria-hidden />
                <span>No bids yet</span>
              </>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-1 font-semibold text-subtle">
            <Timer className="size-3.5" aria-hidden />
            {live ? "Live now" : "Closed"}
          </span>
        </div>
      </div>
    </Link>
  );
}
