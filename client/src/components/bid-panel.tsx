"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpRight, RefreshCw, Zap } from "lucide-react";
import Link from "next/link";
import {
  type FormEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiRequestError, auctionsApi, toApiError } from "@/lib/api";
import { formatCredits } from "@/lib/format";
import { queryKeys } from "@/lib/queries";
import type { AuctionDetail, PlaceBidResponse } from "@/lib/types";
import { useAuthStore, useUIStore } from "@/store";

const ERROR_TITLES: Record<string, string> = {
  STALE_STATE: "The auction changed",
  BID_TOO_LOW: "Bid too low",
  INSUFFICIENT_CREDITS: "Not enough credits",
  SELF_BID: "You can't bid on your own auction",
  AUCTION_ENDED: "This auction has ended",
  AUCTION_NOT_LIVE: "This auction isn't live",
  UNAUTHORIZED: "Sign in to bid",
  RATE_LIMITED: "Slow down a moment",
  IDEMPOTENCY_CONFLICT: "Bid already submitted",
};

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function BidPanel({
  auction,
  versionRef,
}: {
  auction: AuctionDetail;
  versionRef: RefObject<number | undefined>;
}) {
  const user = useAuthStore((state) => state.user);
  const pushToast = useUIStore((state) => state.pushToast);
  const queryClient = useQueryClient();

  const minBid = auction.currentPrice + auction.minIncrement;
  const [amount, setAmount] = useState(String(minBid));
  const [touched, setTouched] = useState(false);
  const [formError, setFormError] = useState<ApiRequestError | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const ended = auction.status !== "LIVE";

  // Keep the suggested amount in sync with live price changes until the user edits it.
  useEffect(() => {
    if (!touched) setAmount(String(minBid));
  }, [minBid, touched]);

  const mutation = useMutation<PlaceBidResponse, Error, number>({
    mutationFn: (value) => {
      // A retry reuses this key; a new attempt gets a fresh one after success.
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = newIdempotencyKey();
      }
      return auctionsApi.placeBid(
        auction.id,
        { amount: value, expectedVersion: versionRef.current },
        idempotencyKeyRef.current,
      );
    },
    onSuccess: (result) => {
      idempotencyKeyRef.current = null;
      setFormError(null);
      setTouched(false);
      queryClient.setQueryData(
        queryKeys.auctions.detail(auction.id),
        result.auction,
      );
      versionRef.current = result.auction.version;
      queryClient.setQueryData(
        queryKeys.auctions.bids(auction.id),
        (previous: unknown) => {
          if (typeof previous !== "object" || previous === null) {
            return { items: [result.bid], nextCursor: null };
          }
          const state = previous as {
            items: (typeof result.bid)[];
            nextCursor: string | null;
          };
          if (state.items.some((bid) => bid.id === result.bid.id)) return state;
          return {
            ...state,
            items: [result.bid, ...state.items].slice(0, 20),
          };
        },
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.auctions.activity(auction.id),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.root });
      // Refresh the session so the header credit balance stays accurate.
      void queryClient.invalidateQueries({ queryKey: queryKeys.me.session });
      pushToast({
        kind: result.extended ? "warning" : "success",
        title: result.duplicate ? "Bid already recorded" : "Bid placed!",
        description: result.extended
          ? "Your bid triggered an extension — the clock just got longer."
          : `You're leading at ${formatCredits(result.bid.amount)} credits.`,
      });
    },
    onError: (error) => {
      const normalized = toApiError(error);
      setFormError(normalized);
      if (normalized.auction) {
        queryClient.setQueryData(
          queryKeys.auctions.detail(auction.id),
          normalized.auction,
        );
        versionRef.current = normalized.auction.version;
      }
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(amount);

    if (!Number.isFinite(value) || value < minBid) {
      setFormError(
        new ApiRequestError({
          code: "BID_TOO_LOW",
          message: `Enter at least ${formatCredits(minBid)} credits.`,
        }),
      );
      return;
    }

    setFormError(null);
    mutation.mutate(value);
  }

  function refreshState() {
    setFormError(null);
    setTouched(false);
    void queryClient.invalidateQueries({
      queryKey: queryKeys.auctions.detail(auction.id),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.auctions.bids(auction.id),
    });
  }

  const numericAmount = Number(amount);
  const overBalance = Boolean(user && numericAmount > user.credits);

  return (
    <section className="panel p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="font-display text-xl uppercase text-ink">Place a bid</h2>
        {user ? (
          <span className="pill border-warm bg-warm-soft text-warm">
            <Zap className="size-3" aria-hidden />
            {formatCredits(user.credits)} cr
          </span>
        ) : null}
      </div>

      {!user ? (
        <div className="rounded-xl border border-line bg-raised p-4 text-center">
          <p className="text-sm text-ink-soft">
            You need an account to join the bidding.
          </p>
          <Link href="/login" className="btn-primary mt-4 w-full">
            Sign in to bid <ArrowUpRight className="size-4" aria-hidden />
          </Link>
          <p className="mt-3 text-xs text-subtle">
            Demo: alice@flashbid.dev / password123
          </p>
        </div>
      ) : ended ? (
        <div className="rounded-xl border border-line bg-raised p-4 text-center">
          <p className="font-display text-lg text-ink">Bidding is closed</p>
          <p className="mt-1 text-xs text-muted">
            {auction.winner
              ? `${auction.winner.displayName} won at ${formatCredits(auction.currentPrice)} credits.`
              : "This auction ended without a winner."}
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="field-label" htmlFor="bid-amount">
              Your bid (credits)
            </label>
            <div className="relative">
              <input
                id="bid-amount"
                type="number"
                inputMode="numeric"
                min={minBid}
                step={auction.minIncrement || 1}
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  setTouched(true);
                }}
                className="field pr-24 font-mono text-base font-bold"
                aria-invalid={Boolean(formError)}
              />
              <span className="field-suffix absolute top-1/2 right-3 -translate-y-1/2 text-[10px] font-bold tracking-wider uppercase">
                credits
              </span>
            </div>
            <p className="field-hint">
              Minimum bid {formatCredits(minBid)} · increment{" "}
              {formatCredits(auction.minIncrement)}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[1, 3, 5].map((multiple) => {
              const value =
                auction.currentPrice + auction.minIncrement * multiple;
              const active = numericAmount === value;
              return (
                <button
                  key={multiple}
                  type="button"
                  onClick={() => {
                    setAmount(String(value));
                    setTouched(true);
                    setFormError(null);
                  }}
                  className={`rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                    active
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line bg-raised text-ink-soft hover:border-accent hover:text-accent"
                  }`}
                >
                  +{formatCredits(auction.minIncrement * multiple)}
                </button>
              );
            })}
          </div>

          {overBalance ? (
            <p className="rounded-lg border border-warm bg-warm-soft px-3 py-2 text-xs text-warm">
              This bid exceeds your credit balance.
            </p>
          ) : null}

          {formError ? (
            <div className="rounded-lg border border-danger bg-danger-soft p-3">
              <div className="flex items-center gap-2 text-danger">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                <p className="text-sm font-bold">
                  {ERROR_TITLES[formError.code] ?? "Bid failed"}
                </p>
              </div>
              <p className="field-error">{formError.message}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={refreshState}
                  className="inline-flex items-center gap-1.5 rounded-md border border-danger px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-danger transition-colors hover:bg-danger-soft"
                >
                  <RefreshCw className="size-3.5" aria-hidden /> Refresh state
                </button>
                {formError.code === "UNAUTHORIZED" ? (
                  <Link
                    href="/login"
                    className="text-[11px] font-bold text-accent underline"
                  >
                    Sign in
                  </Link>
                ) : null}
                <span className="font-mono text-[10px] text-danger">
                  {formError.code}
                </span>
              </div>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={mutation.isPending}
            className="btn-primary w-full"
          >
            {mutation.isPending
              ? "Submitting…"
              : `Bid ${formatCredits(numericAmount || 0)} cr`}
            {!mutation.isPending && (
              <ArrowUpRight className="size-4" aria-hidden />
            )}
          </button>
          <p className="text-center font-mono text-[10px] text-subtle">
            expectedVersion: {versionRef.current ?? "—"} · idempotent retries
            enabled
          </p>
        </form>
      )}
    </section>
  );
}
