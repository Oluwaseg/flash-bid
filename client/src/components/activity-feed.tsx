"use client";

import { Clock3, Gavel, TimerReset, Trophy } from "lucide-react";
import { formatCredits } from "@/lib/format";
import type { ActivityEvent } from "@/lib/types";
import { ClientTime } from "./countdown";

const ICONS = {
  AUCTION_CREATED: Gavel,
  BID_PLACED: Clock3,
  AUCTION_EXTENDED: TimerReset,
  AUCTION_ENDED: Trophy,
} as const;

function describe(event: ActivityEvent): string {
  const payload = event.payload as Record<string, unknown>;
  const name =
    typeof payload.displayName === "string" ? payload.displayName : "Someone";
  const amount =
    typeof payload.amount === "number"
      ? payload.amount
      : Number(payload.amount ?? 0);

  switch (event.type) {
    case "AUCTION_CREATED":
      return "Auction opened for bidding.";
    case "BID_PLACED":
      return `${name} placed a bid of ${formatCredits(amount)} credits.`;
    case "AUCTION_EXTENDED":
      return `Anti-sniping triggered — ${String(payload.extensionSeconds ?? 30)}s added.`;
    case "AUCTION_ENDED":
      return "The hammer fell. Auction ended.";
    default:
      return "Auction activity updated.";
  }
}

export function ActivityFeed({ events }: { events: ActivityEvent[] }) {
  if (events.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-subtle">
        Activity will appear here as the auction unfolds.
      </p>
    );
  }

  return (
    <ol className="space-y-3">
      {events.map((event) => {
        const Icon = ICONS[event.type];
        return (
          <li key={event.id} className="flex gap-3">
            <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-line bg-raised text-muted">
              <Icon className="size-3.5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-ink-soft">{describe(event)}</p>
              <p className="mt-0.5 text-[11px] text-subtle">
                <ClientTime iso={event.createdAt} /> ·{" "}
                {event.type.replaceAll("_", " ").toLowerCase()}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
