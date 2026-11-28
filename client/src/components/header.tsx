"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Gavel, LogOut, Zap } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { authApi } from "@/lib/api";
import { formatCredits } from "@/lib/format";
import { notificationQueries, queryKeys } from "@/lib/queries";
import { useAuthStore, useUIStore } from "@/store";
import { useSocket } from "./socket-provider";
import { ThemeToggle } from "./theme-toggle";

const NAV = [
  { href: "/", label: "Auctions" },
  { href: "/auctions/new", label: "Sell" },
  { href: "/me", label: "My bids" },
];

export function Header() {
  const user = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clear);
  const pushToast = useUIStore((state) => state.pushToast);
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const { connected } = useSocket();

  const { data: notificationData } = useQuery({
    ...notificationQueries.list(),
    enabled: Boolean(user),
  });
  const unread = notificationData?.unreadCount ?? 0;

  async function handleLogout() {
    try {
      await authApi.logout();
    } catch {
      // Clear local state even when the server is unreachable.
    }
    queryClient.removeQueries({ queryKey: queryKeys.me.session });
    queryClient.removeQueries({ queryKey: queryKeys.notifications.root });
    clearAuth();
    pushToast({ kind: "info", title: "Signed out" });
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex items-center gap-2.5"
          aria-label="FlashBid home"
        >
          <span className="grid size-9 place-items-center rounded-lg bg-accent text-on-accent shadow-lg shadow-accent transition-transform group-hover:rotate-6">
            <Zap className="size-5 fill-on-accent" aria-hidden />
          </span>
          <span className="font-display text-xl leading-none tracking-tight text-ink">
            FLASH<span className="text-accent">BID</span>
          </span>
        </Link>

        <nav className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 sm:order-none sm:w-auto sm:flex-1 sm:pb-0">
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider transition-colors sm:text-sm ${
                  active
                    ? "bg-raised text-accent"
                    : "text-muted hover:bg-raised hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2 sm:ml-0">
          <span
            className="hidden items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-muted md:inline-flex"
            title={
              connected ? "Realtime connected" : "Reconnecting to realtime feed"
            }
          >
            <span
              className={`size-1.5 rounded-full ${connected ? "animate-pulse bg-accent" : "bg-subtle"}`}
            />
            {connected ? "Live" : "Offline"}
          </span>

          <ThemeToggle />

          {user ? (
            <>
              <span className="hidden items-center gap-1.5 rounded-lg border border-warm bg-warm-soft px-2.5 py-1.5 text-xs font-bold text-warm sm:inline-flex">
                <Zap className="size-3.5" aria-hidden />
                {formatCredits(user.credits)} cr
              </span>
              <Link
                href="/notifications"
                className={`relative rounded-lg p-2 transition-colors hover:bg-raised ${
                  pathname === "/notifications"
                    ? "text-accent"
                    : "text-ink-soft"
                }`}
                aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
              >
                <Bell className="size-4.5" aria-hidden />
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-black text-on-accent">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </Link>
              <Link
                href="/me"
                className="hidden max-w-32 truncate rounded-lg px-2 py-1.5 text-xs font-semibold text-ink-soft transition-colors hover:bg-raised hover:text-ink lg:block"
              >
                {user.displayName}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg p-2 text-muted transition-colors hover:bg-raised hover:text-danger"
                aria-label="Log out"
                title="Log out"
              >
                <LogOut className="size-4.5" aria-hidden />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider text-ink-soft transition-colors hover:text-ink"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-black uppercase tracking-wider text-on-accent transition-colors hover:bg-warm"
              >
                <Gavel className="size-3.5" aria-hidden />
                Join
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
