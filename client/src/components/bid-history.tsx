"use client";

import { Crown, Gavel } from "lucide-react";
import { formatCredits } from "@/lib/format";
import type { Bid } from "@/lib/types";
import { ClientTime } from "./countdown";

export function BidHistory({
  bids,
  currentUserId,
}: {
  bids: Bid[];
  currentUserId?: string;
}) {
  if (bids.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-subtle">
        No bids yet — be the first to take the lead.
      </p>
    );
  }

  return (
    <ol className="divide-y divide-line">
      {bids.map((bid) => {
        const mine = Boolean(currentUserId && bid.bidder.id === currentUserId);
        return (
          <li
            key={bid.id}
            className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
          >
            <span
              className={`grid size-8 shrink-0 place-items-center rounded-lg ${
                bid.status === "WINNING"
                  ? "bg-accent-soft text-accent"
                  : "bg-raised text-subtle"
              }`}
            >
              {bid.status === "WINNING" ? (
                <Crown className="size-4" aria-hidden />
              ) : (
                <Gavel className="size-4" aria-hidden />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">
                {bid.bidder.displayName}
                {mine && (
                  <span className="ml-2 text-[10px] font-bold tracking-wider text-accent uppercase">
                    You
                  </span>
                )}
              </p>
              <p className="text-[11px] text-subtle">
                Bid #{bid.sequence} · <ClientTime iso={bid.createdAt} />
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm font-bold text-ink">
                {formatCredits(bid.amount)}
              </p>
              <p
                className={`text-[10px] font-bold tracking-wider uppercase ${
                  bid.status === "WINNING" ? "text-accent" : "text-subtle"
                }`}
              >
                {bid.status === "WINNING" ? "Winning" : "Outbid"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
