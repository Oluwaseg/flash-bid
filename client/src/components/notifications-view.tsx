"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  Gavel,
  RefreshCw,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { notificationsApi, toApiError } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { notificationQueries, queryKeys } from "@/lib/queries";
import type { Notification, NotificationsResponse } from "@/lib/types";
import { useAuthStore, useUIStore } from "@/store";
import { ClientTime } from "./countdown";

const ICONS = {
  OUTBID: Gavel,
  WON: Trophy,
  LOST: Bell,
  AUCTION_ENDED: BellRing,
} as const;

export function NotificationsView() {
  const user = useAuthStore((state) => state.user);
  const authChecked = useAuthStore((state) => state.authChecked);
  const pushToast = useUIStore((state) => state.pushToast);
  const queryClient = useQueryClient();

  const notifications = useQuery({
    ...notificationQueries.list(),
    enabled: Boolean(user),
  });

  const markAll = useMutation({
    mutationFn: () => notificationsApi.markRead(),
    onSuccess: () => {
      queryClient.setQueryData<NotificationsResponse>(
        queryKeys.notifications.list,
        (previous) =>
          previous
            ? {
                unreadCount: 0,
                items: previous.items.map((item) => ({
                  ...item,
                  readAt: item.readAt ?? new Date().toISOString(),
                })),
              }
            : previous,
      );
      pushToast({ kind: "success", title: "All caught up" });
    },
    onError: (error) =>
      pushToast({
        kind: "error",
        title: "Could not mark as read",
        description: toApiError(error).message,
      }),
  });

  const markOne = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead([id]),
    onSuccess: (_result, id) => {
      queryClient.setQueryData<NotificationsResponse>(
        queryKeys.notifications.list,
        (previous) =>
          previous
            ? {
                unreadCount: Math.max(0, previous.unreadCount - 1),
                items: previous.items.map((item) =>
                  item.id === id
                    ? {
                        ...item,
                        readAt: item.readAt ?? new Date().toISOString(),
                      }
                    : item,
                ),
              }
            : previous,
      );
    },
  });

  if (!authChecked) return <div className="skeleton h-96 rounded-2xl" />;

  if (!user) {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-14 text-center">
        <Bell className="mx-auto size-9 text-warm" aria-hidden />
        <h1 className="mt-4 font-display text-3xl uppercase text-ink">
          Sign in for updates
        </h1>
        <p className="mt-2 text-sm text-muted">
          Outbid alerts and win notifications appear here in real time.
        </p>
        <Link href="/login" className="btn-primary mt-6">
          Log in <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    );
  }

  const items: Notification[] = notifications.data?.items ?? [];
  const unread = notifications.data?.unreadCount ?? 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-black tracking-[0.25em] text-accent uppercase">
            Inbox
          </p>
          <h1 className="mt-2 font-display text-5xl uppercase text-ink">
            Notifications
          </h1>
          <p className="mt-2 text-sm text-muted">
            {unread} unread · updates arrive instantly while you browse.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void notifications.refetch()}
            className="btn-secondary"
            aria-label="Refresh notifications"
          >
            <RefreshCw className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={unread === 0 || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            <CheckCheck className="size-4" aria-hidden /> Mark all read
          </button>
        </div>
      </div>

      {notifications.isPending ? (
        <div className="space-y-3">
          <div className="skeleton h-24 rounded-xl" />
          <div className="skeleton h-24 rounded-xl" />
          <div className="skeleton h-24 rounded-xl" />
        </div>
      ) : notifications.isError ? (
        <div className="panel px-6 py-12 text-center">
          <p className="text-sm text-danger">
            {errorMessage(notifications.error)}
          </p>
          <button
            type="button"
            onClick={() => void notifications.refetch()}
            className="btn-secondary mt-4"
          >
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="panel px-6 py-14 text-center">
          <Bell className="mx-auto size-8 text-subtle" aria-hidden />
          <p className="mt-3 text-sm text-muted">No notifications yet.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const Icon = ICONS[item.type];
            const unreadItem = item.readAt === null;
            return (
              <li key={item.id}>
                <div
                  className={`panel flex items-start gap-4 p-4 ${
                    unreadItem ? "border-accent bg-accent-soft" : ""
                  }`}
                >
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-lg ${
                      item.type === "WON"
                        ? "bg-accent-soft text-accent"
                        : item.type === "OUTBID"
                          ? "bg-warm-soft text-warm"
                          : "bg-raised text-muted"
                    }`}
                  >
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-ink">{item.title}</p>
                      {unreadItem && (
                        <span
                          className="size-1.5 rounded-full bg-accent"
                          title="Unread"
                        />
                      )}
                    </div>
                    <p className="mt-1 text-sm leading-6 text-muted">
                      {item.body}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <Link
                        href={`/auctions/${item.auctionId}`}
                        className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-accent hover:underline"
                      >
                        View auction{" "}
                        <ArrowRight className="size-3" aria-hidden />
                      </Link>
                      <span className="text-[11px] text-subtle">
                        <ClientTime iso={item.createdAt} />
                      </span>
                      {unreadItem && (
                        <button
                          type="button"
                          onClick={() => markOne.mutate(item.id)}
                          disabled={markOne.isPending}
                          className="text-[11px] font-semibold text-subtle hover:text-ink"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
