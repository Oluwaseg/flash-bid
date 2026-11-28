"use client";

import { useEffect, useRef, useState } from "react";
import { formatDuration } from "@/lib/format";

type CountdownProps = {
  endsAt: string;
  className?: string;
  showLabel?: boolean;
};

export function Countdown({
  endsAt,
  className,
  showLabel = false,
}: CountdownProps) {
  const [now, setNow] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const previousEnd = useRef(endsAt);

  useEffect(() => {
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (previousEnd.current === endsAt) return;
    previousEnd.current = endsAt;
    setFlash(true);
    const timeout = window.setTimeout(() => setFlash(false), 2_500);
    return () => window.clearTimeout(timeout);
  }, [endsAt]);

  const remaining = now === null ? null : new Date(endsAt).getTime() - now;
  const finished = remaining !== null && remaining <= 0;

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 font-mono tabular-nums transition-all duration-500",
        flash ? "scale-105 text-accent" : "text-ink-soft",
        finished ? "text-subtle" : "",
        className ?? "",
      ].join(" ")}
      aria-live="off"
      data-extended={flash ? "true" : undefined}
    >
      {showLabel && (
        <span className="font-sans text-[10px] font-bold uppercase tracking-widest text-subtle">
          {finished ? "Ended" : "Ends in"}
        </span>
      )}
      {now === null
        ? "--:--:--"
        : finished
          ? "00:00:00"
          : formatDuration(remaining as number)}
      {flash && (
        <span className="rounded-full border border-accent bg-accent-soft px-1.5 py-0.5 font-sans text-[9px] font-black uppercase tracking-wider text-accent">
          +time
        </span>
      )}
    </span>
  );
}

export function ClientTime({
  iso,
  className,
}: {
  iso: string;
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <time dateTime={iso} suppressHydrationWarning className={className}>
      {mounted
        ? new Date(iso).toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
          })
        : "--:--"}
    </time>
  );
}
