import { queryOptions } from "@tanstack/react-query";
import {
  auctionsApi,
  authApi,
  meApi,
  notificationsApi,
  toApiError,
} from "./api";
import type { StatusFilter } from "./types";

async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw toApiError(error);
  }
}

export const queryKeys = {
  auctions: {
    root: ["auctions"] as const,
    list: (status: StatusFilter, q: string, page: number) =>
      ["auctions", "list", status, q, page] as const,
    detail: (id: string) => ["auctions", "detail", id] as const,
    bids: (id: string) => ["auctions", "bids", id] as const,
    activity: (id: string) => ["auctions", "activity", id] as const,
  },
  me: {
    root: ["me"] as const,
    session: ["me", "session"] as const,
    bids: ["me", "bids"] as const,
    auctions: ["me", "auctions"] as const,
  },
  notifications: {
    root: ["notifications"] as const,
    list: ["notifications", "list"] as const,
  },
};

export const sessionQuery = queryOptions({
  queryKey: queryKeys.me.session,
  queryFn: () => run(() => authApi.me()),
  staleTime: 30_000,
  retry: false,
});

export const auctionQueries = {
  list: (status: StatusFilter, q: string, page: number) =>
    queryOptions({
      queryKey: queryKeys.auctions.list(status, q, page),
      queryFn: () =>
        run(() => auctionsApi.list({ status, q, page, limit: 12 })),
      staleTime: 10_000,
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: queryKeys.auctions.detail(id),
      queryFn: () => run(() => auctionsApi.get(id)),
      staleTime: 10_000,
    }),
  bids: (id: string) =>
    queryOptions({
      queryKey: queryKeys.auctions.bids(id),
      queryFn: () => run(() => auctionsApi.bids(id)),
      staleTime: 10_000,
    }),
  activity: (id: string) =>
    queryOptions({
      queryKey: queryKeys.auctions.activity(id),
      queryFn: () => run(() => auctionsApi.activity(id)),
      staleTime: 10_000,
    }),
};

export const meQueries = {
  bids: () =>
    queryOptions({
      queryKey: queryKeys.me.bids,
      queryFn: () => run(() => meApi.bids()),
      staleTime: 10_000,
    }),
  auctions: () =>
    queryOptions({
      queryKey: queryKeys.me.auctions,
      queryFn: () => run(() => meApi.auctions()),
      staleTime: 10_000,
    }),
};

export const notificationQueries = {
  list: () =>
    queryOptions({
      queryKey: queryKeys.notifications.list,
      queryFn: () => run(() => notificationsApi.list()),
      staleTime: 10_000,
    }),
};
