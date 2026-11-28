"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Crown,
  Eye,
  Gavel,
  RefreshCw,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { errorMessage, formatCredits } from "@/lib/format";
import { auctionQueries, queryKeys } from "@/lib/queries";
import type { AuctionDetail, BidsResponse } from "@/lib/types";
import { useAuthStore, useUIStore } from "@/store";
import { ActivityFeed } from "./activity-feed";
import { StatusBadge } from "./auction-card";
import { BidHistory } from "./bid-history";
import { BidPanel } from "./bid-panel";
import { Countdown } from "./countdown";
import { useAuctionRoom, useSocketEvent } from "./socket-provider";

export function AuctionDetailView({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const pushToast = useUIStore((state) => state.pushToast);
  const versionRef = useRef<number | undefined>(undefined);

  const detail = useQuery(auctionQueries.detail(id));
  const bids = useQuery(auctionQueries.bids(id));
  const activity = useQuery(auctionQueries.activity(id));

  const detailKey = queryKeys.auctions.detail(id);
  const bidsKey = queryKeys.auctions.bids(id);

  useAuctionRoom(id);

  useEffect(() => {
    if (detail.data) versionRef.current = detail.data.version;
  }, [detail.data]);

  useSocketEvent("bid:placed", ({ bid, auction, watcherCount }) => {
    if (auction.id !== id) return;
    const previous = queryClient.getQueryData<AuctionDetail>(detailKey);
    const wasLeading = Boolean(user && previous?.leader?.id === user.id);

    queryClient.setQueryData<AuctionDetail>(detailKey, {
      ...(previous ?? auction),
      ...auction,
      watcherCount,
    });
    queryClient.setQueryData<BidsResponse>(bidsKey, (current) => {
      if (!current) return { items: [bid], nextCursor: null };
      if (current.items.some((item) => item.id === bid.id)) return current;
      return { ...current, items: [bid, ...current.items].slice(0, 20) };
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.auctions.activity(id),
    });
    versionRef.current = auction.version;

    if (
      wasLeading &&
      bid.bidder.id !== user?.id &&
      auction.leader?.id !== user?.id
    ) {
      pushToast({
        kind: "warning",
        title: "You've been outbid!",
        description: `${bid.bidder.displayName} bid ${formatCredits(bid.amount)} credits.`,
      });
    }
  });

  useSocketEvent("auction:extended", ({ endsAt, version }) => {
    queryClient.setQueryData<AuctionDetail>(detailKey, (previous) =>
      previous
        ? { ...previous, endsAt, version: Math.max(previous.version, version) }
        : previous,
    );
    versionRef.current = Math.max(versionRef.current ?? 0, version);
    void queryClient.invalidateQueries({
      queryKey: queryKeys.auctions.activity(id),
    });
    pushToast({
      kind: "info",
      title: "Clock extended",
      description: "Anti-sniping protection added time to this auction.",
    });
  });

  useSocketEvent("auction:ended", ({ winner, finalPrice, version }) => {
    queryClient.setQueryData<AuctionDetail>(detailKey, (previous) =>
      previous
        ? {
            ...previous,
            status: "ENDED",
            winner,
            leader: winner,
            currentPrice: finalPrice,
            version: Math.max(previous.version, version),
          }
        : previous,
    );
    versionRef.current = Math.max(versionRef.current ?? 0, version);
    void queryClient.invalidateQueries({
      queryKey: queryKeys.auctions.activity(id),
    });
    void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.root });

    if (user && winner?.id === user.id) {
      pushToast({
        kind: "success",
        title: "You won this auction!",
        description: `Final price: ${formatCredits(finalPrice)} credits.`,
      });
    } else {
      pushToast({
        kind: "info",
        title: "Auction ended",
        description: winner
          ? `${winner.displayName} won at ${formatCredits(finalPrice)} credits.`
          : "No winner was declared.",
      });
    }
  });

  useSocketEvent("presence:update", ({ auctionId, watcherCount }) => {
    if (auctionId !== id) return;
    queryClient.setQueryData<AuctionDetail>(detailKey, (previous) =>
      previous ? { ...previous, watcherCount } : previous,
    );
  });

  if (detail.isPending) {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <div className="skeleton aspect-16/10 rounded-2xl" />
          <div className="skeleton h-40 rounded-2xl" />
        </div>
        <div className="space-y-4">
          <div className="skeleton h-64 rounded-2xl" />
          <div className="skeleton h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <div className="panel mx-auto max-w-xl px-6 py-14 text-center">
        <Gavel className="mx-auto size-9 text-warm" aria-hidden />
        <h1 className="mt-4 font-display text-3xl uppercase text-ink">
          Auction unavailable
        </h1>
        <p className="mt-2 text-sm text-muted">{errorMessage(detail.error)}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="btn-secondary">
            <ArrowLeft className="size-4" aria-hidden /> All auctions
          </Link>
          <button
            type="button"
            className="btn-primary"
            onClick={() => void detail.refetch()}
          >
            <RefreshCw className="size-4" aria-hidden /> Try again
          </button>
        </div>
      </div>
    );
  }

  const auction = detail.data;
  const live = auction.status === "LIVE";
  const won = Boolean(user && auction.winner?.id === user.id);

  return (
    <div className="space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted transition-colors hover:text-accent"
      >
        <ArrowLeft className="size-4" aria-hidden /> All auctions
      </Link>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <section className="panel overflow-hidden">
            <div className="relative aspect-16/10 bg-surface-2">
              {auction.imageUrl ? (
                // biome-ignore lint/performance/noImgElement: arbitrary remote hosts are supplied by the API
                <img
                  src={auction.imageUrl}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                <div className="art-placeholder grid size-full place-items-center">
                  <Gavel
                    className="size-24 text-accent/20"
                    strokeWidth={1}
                    aria-hidden
                  />
                </div>
              )}
              <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                <StatusBadge status={auction.status} />
                {auction.extensionThresholdSeconds > 0 && (
                  <span className="pill border-info bg-info-soft text-info">
                    <ShieldCheck className="size-3" aria-hidden /> Anti-snipe on
                  </span>
                )}
              </div>
            </div>
          </section>

          <section className="panel p-5 sm:p-6">
            <h2 className="font-display text-xl uppercase text-ink">
              About this lot
            </h2>
            <p className="mt-3 text-sm leading-7 text-ink-soft whitespace-pre-wrap">
              {auction.description || "No description provided by the seller."}
            </p>
            {auction.extensionThresholdSeconds > 0 && (
              <p className="mt-4 rounded-lg border border-line bg-raised px-3 py-2.5 text-xs text-muted">
                Bids in the final {auction.extensionThresholdSeconds}s extend
                the auction by{" "}
                <span className="font-bold text-info">
                  {auction.extensionSeconds}s
                </span>
                .
              </p>
            )}
          </section>

          <section className="panel p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl uppercase text-ink">
                Bid history
              </h2>
              <button
                type="button"
                onClick={() => void bids.refetch()}
                className="rounded-md p-1.5 text-subtle transition-colors hover:bg-raised hover:text-accent"
                aria-label="Refresh bid history"
              >
                <RefreshCw className="size-4" aria-hidden />
              </button>
            </div>
            {bids.isPending ? (
              <div className="space-y-3">
                <div className="skeleton h-12 rounded-lg" />
                <div className="skeleton h-12 rounded-lg" />
              </div>
            ) : bids.isError ? (
              <p className="text-sm text-danger">{errorMessage(bids.error)}</p>
            ) : (
              <BidHistory
                bids={bids.data?.items ?? []}
                currentUserId={user?.id}
              />
            )}
          </section>

          <section className="panel p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl uppercase text-ink">
                Activity feed
              </h2>
              <button
                type="button"
                onClick={() => void activity.refetch()}
                className="rounded-md p-1.5 text-subtle transition-colors hover:bg-raised hover:text-accent"
                aria-label="Refresh activity"
              >
                <RefreshCw className="size-4" aria-hidden />
              </button>
            </div>
            {activity.isPending ? (
              <div className="space-y-3">
                <div className="skeleton h-10 rounded-lg" />
                <div className="skeleton h-10 rounded-lg" />
              </div>
            ) : activity.isError ? (
              <p className="text-sm text-danger">
                {errorMessage(activity.error)}
              </p>
            ) : (
              <ActivityFeed events={activity.data?.items ?? []} />
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <section className="panel p-5 sm:p-6">
            <h1 className="font-display text-3xl uppercase text-ink sm:text-4xl">
              {auction.title}
            </h1>
            <p className="mt-2 text-xs text-subtle">
              Seller:{" "}
              <span className="text-ink-soft">
                {auction.seller.displayName}
              </span>
            </p>

            {!live && (
              <div
                className={`mt-4 rounded-xl border p-3.5 ${
                  won
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-warm bg-warm-soft text-warm"
                }`}
              >
                <p className="flex items-center gap-2 text-sm font-bold">
                  <Trophy className="size-4" aria-hidden />
                  {won
                    ? "You won this auction!"
                    : auction.status === "CANCELLED"
                      ? "Auction cancelled"
                      : "Auction ended"}
                </p>
                <p className="mt-1 text-xs opacity-80">
                  {auction.winner
                    ? `${auction.winner.displayName} won at ${formatCredits(auction.currentPrice)} credits.`
                    : "No winner was declared."}
                </p>
              </div>
            )}

            <div className="mt-5 rounded-xl border border-accent bg-accent-soft p-4">
              <p className="text-[10px] font-black tracking-[0.2em] text-accent uppercase">
                Current price
              </p>
              <p className="mt-1 font-display text-5xl text-ink">
                <span className="text-accent">
                  {formatCredits(auction.currentPrice)}
                </span>{" "}
                <span className="text-lg text-subtle">cr</span>
              </p>
              <div className="mt-3 border-t border-line pt-3">
                <Countdown
                  endsAt={auction.endsAt}
                  showLabel
                  className="text-lg font-bold"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-line bg-raised p-3">
                <p className="text-[9px] font-bold tracking-widest text-subtle uppercase">
                  Leader
                </p>
                <p className="mt-1 flex items-center gap-1.5 truncate text-sm font-bold text-ink">
                  {auction.leader ? (
                    <>
                      <Crown
                        className="size-3.5 shrink-0 text-warm"
                        aria-hidden
                      />
                      <span className="truncate">
                        {auction.leader.displayName}
                      </span>
                    </>
                  ) : (
                    <span className="text-subtle">No bids yet</span>
                  )}
                </p>
              </div>
              <div className="rounded-lg border border-line bg-raised p-3">
                <p className="text-[9px] font-bold tracking-widest text-subtle uppercase">
                  Watchers
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Eye className="size-3.5 text-subtle" aria-hidden />
                  {auction.watcherCount} watching
                </p>
              </div>
              <div className="rounded-lg border border-line bg-raised p-3">
                <p className="text-[9px] font-bold tracking-widest text-subtle uppercase">
                  Total bids
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Gavel className="size-3.5 text-subtle" aria-hidden />
                  {auction.bidCount} bids
                </p>
              </div>
              <div className="rounded-lg border border-line bg-raised p-3">
                <p className="text-[9px] font-bold tracking-widest text-subtle uppercase">
                  Min increment
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-ink">
                  {formatCredits(auction.minIncrement)} cr
                </p>
              </div>
            </div>
          </section>

          <BidPanel auction={auction} versionRef={versionRef} />
        </aside>
      </div>
    </div>
  );
}
