"use client";

import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { queryKeys, sessionQuery } from "@/lib/queries";
import { useAuthStore, useUIStore } from "@/store";
import { SocketProvider, useSocketEvent } from "./socket-provider";
import { Toaster } from "./toaster";

function AuthBootstrap() {
  const { data: user, isPending } = useQuery(sessionQuery);
  const setUser = useAuthStore((state) => state.setUser);
  const clear = useAuthStore((state) => state.clear);

  useEffect(() => {
    if (user) setUser(user);
    else if (!isPending) clear();
  }, [clear, isPending, setUser, user]);

  return null;
}

/** Global socket effects: feed invalidation and user notifications. */
function SocketBridge() {
  const queryClient = useQueryClient();
  const pushToast = useUIStore((state) => state.pushToast);

  useSocketEvent("auction:created", ({ auction }) => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.root });
    pushToast({
      kind: "info",
      title: "New auction live",
      description: auction.title,
    });
  });

  useSocketEvent("bid:placed", () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.root });
  });

  useSocketEvent("auction:extended", () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.root });
  });

  useSocketEvent("auction:ended", () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.root });
  });

  useSocketEvent("presence:update", ({ auctionId, watcherCount }) => {
    queryClient.setQueryData(
      queryKeys.auctions.detail(auctionId),
      (previous: unknown) =>
        typeof previous === "object" && previous !== null
          ? { ...previous, watcherCount }
          : previous,
    );
  });

  useSocketEvent("notification:new", ({ notification }) => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.notifications.root,
    });
    pushToast({
      kind: notification.type === "WON" ? "success" : "warning",
      title: notification.title,
      description: notification.body,
    });
  });

  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
          mutations: { retry: 0 },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <SocketProvider>
        <AuthBootstrap />
        <SocketBridge />
        {children}
        <Toaster />
      </SocketProvider>
    </QueryClientProvider>
  );
}
