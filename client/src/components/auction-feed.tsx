"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Gavel, Radio, RefreshCw, Search, Zap } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/format";
import { auctionQueries, queryKeys } from "@/lib/queries";
import type { StatusFilter } from "@/lib/types";
import { AuctionCard } from "./auction-card";
import { useSocketEvent } from "./socket-provider";

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: "LIVE", label: "Live now" },
  { value: "ENDED", label: "Ended" },
  { value: "ALL", label: "All auctions" },
];

function CardSkeleton() {
  return (
    <div className="panel overflow-hidden">
      <div className="skeleton aspect-16/10" />
      <div className="space-y-3 p-4">
        <div className="skeleton h-6 w-2/3 rounded" />
        <div className="skeleton h-3 w-1/3 rounded" />
        <div className="skeleton h-14 rounded" />
      </div>
    </div>
  );
}

export function AuctionFeed() {
  const [status, setStatus] = useState<StatusFilter>("LIVE");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useSocketEvent("auction:created", () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.root });
  });

  const auctions = useQuery(auctionQueries.list(status, query, page));

  function selectStatus(next: StatusFilter) {
    setStatus(next);
    setPage(1);
  }

  const items = auctions.data?.items ?? [];
  const total = auctions.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 12));

  return (
    <div className="space-y-8">
      <section className="hero-panel px-5 py-10 sm:px-10 sm:py-14">
        <div
          className="absolute -top-24 -right-16 size-72 rounded-full bg-accent-soft blur-3xl"
          aria-hidden
        />
        <div className="relative max-w-2xl">
          <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.25em] text-accent uppercase">
            <Radio className="size-3.5 animate-pulse" aria-hidden />
            The real-time auction floor
          </p>
          <h1 className="mt-4 font-display text-5xl uppercase text-ink sm:text-7xl">
            Bid fast.
            <br />
            <span className="text-accent">Win big.</span>
          </h1>
          <p className="mt-5 max-w-lg text-sm leading-7 text-ink-soft sm:text-base">
            Live prices, instant updates, and anti-sniping protection. Find
            something you love and claim it before the clock runs out.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#auctions" className="btn-primary">
              Browse auctions <ArrowRight className="size-4" aria-hidden />
            </a>
            <Link href="/auctions/new" className="btn-secondary">
              <Gavel className="size-4" aria-hidden /> Sell an item
            </Link>
          </div>
        </div>
      </section>

      <section id="auctions" className="scroll-mt-24 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface-2/70 p-1">
            {FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => selectStatus(filter.value)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition-all sm:text-sm ${
                  status === filter.value
                    ? "bg-accent text-on-accent shadow-lg shadow-accent"
                    : "text-muted hover:bg-raised hover:text-ink"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <label className="relative w-full max-w-sm flex-1 lg:w-72">
              <Search
                className="field-icon absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search auctions…"
                className="field pl-9"
                aria-label="Search auctions"
              />
            </label>
            {auctions.isFetching && !auctions.isPending ? (
              <RefreshCw
                className="size-4 animate-spin text-accent"
                aria-label="Refreshing"
              />
            ) : null}
          </div>
        </div>

        {auctions.isPending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((key) => (
              <CardSkeleton key={key} />
            ))}
          </div>
        ) : auctions.isError ? (
          <div className="panel flex flex-col items-center gap-4 px-6 py-14 text-center">
            <Zap className="size-8 text-warm" aria-hidden />
            <div>
              <h2 className="font-display text-2xl text-ink">
                Auction feed unavailable
              </h2>
              <p className="mt-2 max-w-md text-sm text-muted">
                {errorMessage(auctions.error)}
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void auctions.refetch()}
            >
              <RefreshCw className="size-4" aria-hidden /> Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="panel flex flex-col items-center gap-3 px-6 py-14 text-center">
            <Gavel className="size-8 text-subtle" aria-hidden />
            <h2 className="font-display text-2xl text-ink">
              No auctions here yet
            </h2>
            <p className="max-w-md text-sm text-muted">
              {query
                ? `Nothing matched “${query}”. Try another search.`
                : "Check back soon — new lots go live all the time."}
            </p>
          </div>
        ) : (
          <>
            <p className="text-xs font-semibold tracking-wider text-subtle uppercase">
              {total} {total === 1 ? "auction" : "auctions"} found
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((auction) => (
                <AuctionCard key={auction.id} auction={auction} />
              ))}
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={page <= 1 || auctions.isFetching}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  Previous
                </button>
                <span className="font-mono text-xs text-muted">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={page >= totalPages || auctions.isFetching}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
