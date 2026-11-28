"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Crown,
  Gavel,
  RefreshCw,
  Trophy,
  Wallet,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { errorMessage, formatCredits } from "@/lib/format";
import { meQueries } from "@/lib/queries";
import { useAuthStore } from "@/store";
import { AuctionCard, StatusBadge } from "./auction-card";
import { ClientTime } from "./countdown";

type Tab = "bids" | "auctions";

export function MeView() {
  const user = useAuthStore((state) => state.user);
  const authChecked = useAuthStore((state) => state.authChecked);
  const [tab, setTab] = useState<Tab>("bids");

  const bids = useQuery({ ...meQueries.bids(), enabled: Boolean(user) });
  const auctions = useQuery({
    ...meQueries.auctions(),
    enabled: Boolean(user),
  });

  if (!authChecked) return <div className="skeleton h-96 rounded-2xl" />;

  if (!user) {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-14 text-center">
        <Zap className="mx-auto size-9 text-warm" aria-hidden />
        <h1 className="mt-4 font-display text-3xl uppercase text-ink">
          Sign in to see your bids
        </h1>
        <p className="mt-2 text-sm text-muted">
          Your bidding history, wins, and credit balance live here.
        </p>
        <Link href="/login" className="btn-primary mt-6">
          Log in <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    );
  }

  const myBids = bids.data ?? [];
  const wins = myBids.filter(
    (bid) => bid.status === "WINNING" && bid.auction.status === "ENDED",
  ).length;
  const leading = myBids.filter(
    (bid) => bid.status === "WINNING" && bid.auction.status === "LIVE",
  ).length;
  const outbid = myBids.filter((bid) => bid.status === "OUTBID").length;
  const myAuctions = auctions.data ?? [];

  return (
    <div className="space-y-7">
      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-black tracking-[0.25em] text-accent uppercase">
            Bidder dashboard
          </p>
          <h1 className="mt-2 font-display text-5xl uppercase text-ink sm:text-6xl">
            Hey, {user.displayName}
          </h1>
          <p className="mt-2 text-sm text-muted">{user.email}</p>
        </div>
        <div className="panel flex items-center gap-4 px-5 py-4">
          <span className="grid size-11 place-items-center rounded-xl bg-warm-soft text-warm">
            <Wallet className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-[10px] font-black tracking-widest text-subtle uppercase">
              Credit balance
            </p>
            <p className="font-display text-3xl text-ink">
              {formatCredits(user.credits)}{" "}
              <span className="text-sm text-warm">cr</span>
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Wins", value: wins, icon: Trophy, color: "text-accent" },
          {
            label: "Leading now",
            value: leading,
            icon: Crown,
            color: "text-warm",
          },
          {
            label: "Outbid",
            value: outbid,
            icon: Gavel,
            color: "text-ink-soft",
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="panel flex items-center gap-4 p-5">
              <Icon className={`size-7 ${stat.color}`} aria-hidden />
              <div>
                <p className="font-display text-3xl text-ink">{stat.value}</p>
                <p className="text-[10px] font-bold tracking-widest text-subtle uppercase">
                  {stat.label}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      <section className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
          {(
            [
              { value: "bids", label: "My bids" },
              { value: "auctions", label: "My auctions" },
            ] as Array<{ value: Tab; label: string }>
          ).map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setTab(item.value)}
              className={`rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                tab === item.value
                  ? "bg-accent text-on-accent"
                  : "text-muted hover:bg-raised hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              if (tab === "bids") void bids.refetch();
              else void auctions.refetch();
            }}
            className="ml-auto rounded-md p-2 text-subtle transition-colors hover:text-accent"
            aria-label="Refresh"
          >
            <RefreshCw className="size-4" aria-hidden />
          </button>
        </div>

        {tab === "bids" ? (
          bids.isPending ? (
            <div className="space-y-3">
              <div className="skeleton h-20 rounded-xl" />
              <div className="skeleton h-20 rounded-xl" />
            </div>
          ) : bids.isError ? (
            <p className="text-sm text-danger">{errorMessage(bids.error)}</p>
          ) : myBids.length === 0 ? (
            <div className="panel px-6 py-12 text-center">
              <Gavel className="mx-auto size-8 text-subtle" aria-hidden />
              <p className="mt-3 text-sm text-muted">
                You haven't placed any bids yet.
              </p>
              <Link href="/" className="btn-primary mt-5">
                Find an auction
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {myBids.map((bid) => (
                <Link
                  key={bid.id}
                  href={`/auctions/${bid.auctionId}`}
                  className="panel flex flex-wrap items-center gap-4 p-4 transition-colors hover:border-accent"
                >
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-lg ${
                      bid.status === "WINNING"
                        ? "bg-accent-soft text-accent"
                        : "bg-raised text-subtle"
                    }`}
                  >
                    {bid.status === "WINNING" ? (
                      <Crown className="size-5" aria-hidden />
                    ) : (
                      <Gavel className="size-5" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg text-ink">
                      {bid.auction.title}
                    </p>
                    <p className="mt-1 text-[11px] text-subtle">
                      Bid #{bid.sequence} · <ClientTime iso={bid.createdAt} />
                    </p>
                  </div>
                  <StatusBadge status={bid.auction.status} />
                  <div className="text-right">
                    <p className="font-mono text-base font-bold text-accent">
                      {formatCredits(bid.amount)} cr
                    </p>
                    <p
                      className={`text-[10px] font-bold tracking-wider uppercase ${
                        bid.status === "WINNING" ? "text-accent" : "text-subtle"
                      }`}
                    >
                      {bid.status === "WINNING" ? "Winning" : "Outbid"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )
        ) : auctions.isPending ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="skeleton h-64 rounded-2xl" />
            <div className="skeleton h-64 rounded-2xl" />
          </div>
        ) : auctions.isError ? (
          <p className="text-sm text-danger">{errorMessage(auctions.error)}</p>
        ) : myAuctions.length === 0 ? (
          <div className="panel px-6 py-12 text-center">
            <Gavel className="mx-auto size-8 text-subtle" aria-hidden />
            <p className="mt-3 text-sm text-muted">
              You haven't listed anything yet.
            </p>
            <Link href="/auctions/new" className="btn-primary mt-5">
              Create an auction
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {myAuctions.map((auction) => (
              <AuctionCard key={auction.id} auction={auction} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
