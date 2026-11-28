"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { io, type Socket } from "socket.io-client";
import {
  type ClientEvents,
  type ServerEvents,
  serverEventNames,
} from "@/lib/socket-events";

export const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

type EventHandler<K extends keyof ServerEvents> = (
  payload: ServerEvents[K],
) => void;

type HandlerMap = {
  [K in keyof ServerEvents]?: Set<EventHandler<K>>;
};

type SocketContextValue = {
  socket: Socket | null;
  connected: boolean;
  subscribe: <K extends keyof ServerEvents>(
    event: K,
    handler: EventHandler<K>,
  ) => () => void;
  emit: <K extends keyof ClientEvents>(
    event: K,
    ...args: ClientEvents[K]
  ) => void;
};

const SocketContext = createContext<SocketContextValue | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const handlersRef = useRef<HandlerMap>({});

  useEffect(() => {
    const instance = io(SOCKET_URL, {
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Number.POSITIVE_INFINITY,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5_000,
      timeout: 10_000,
    });

    socketRef.current = instance;

    for (const event of serverEventNames) {
      instance.on(event, (payload: unknown) => {
        const listeners = handlersRef.current[event] as
          | Set<(value: unknown) => void>
          | undefined;
        if (!listeners) return;
        for (const listener of listeners) {
          try {
            listener(payload);
          } catch (error) {
            console.error(`[socket] handler for ${event} failed`, error);
          }
        }
      });
    }

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    instance.on("connect", onConnect);
    instance.on("disconnect", onDisconnect);
    instance.on("connect_error", onDisconnect);

    setSocket(instance);
    setConnected(instance.connected);

    return () => {
      instance.off("connect", onConnect);
      instance.off("disconnect", onDisconnect);
      instance.off("connect_error", onDisconnect);
      instance.removeAllListeners();
      instance.disconnect();
      socketRef.current = null;
      setSocket(null);
      setConnected(false);
    };
  }, []);

  const subscribe = useCallback(
    <K extends keyof ServerEvents>(event: K, handler: EventHandler<K>) => {
      const map = handlersRef.current;
      const listeners = (map[event] ?? new Set()) as Set<EventHandler<K>>;
      listeners.add(handler);
      map[event] = listeners as HandlerMap[K];

      return () => {
        listeners.delete(handler);
        if (listeners.size === 0) delete map[event];
      };
    },
    [],
  );

  const emit = useCallback(
    <K extends keyof ClientEvents>(event: K, ...args: ClientEvents[K]) => {
      socketRef.current?.emit(event, ...args);
    },
    [],
  );

  const value = useMemo<SocketContextValue>(
    () => ({ socket, connected, subscribe, emit }),
    [socket, connected, subscribe, emit],
  );

  return (
    <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
  );
}

export function useSocket(): SocketContextValue {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error("useSocket must be used inside <SocketProvider>");
  }
  return context;
}

/**
 * Subscribe to a typed server event. `useEffectEvent` keeps the callback fresh
 * without re-subscribing on every render, so handlers never capture stale state.
 */
export function useSocketEvent<K extends keyof ServerEvents>(
  event: K,
  handler: EventHandler<K>,
) {
  const { subscribe } = useSocket();
  const onEvent = useEffectEvent(handler);

  useEffect(() => subscribe(event, onEvent), [event, subscribe]);
}

/** Join/leave an auction room, re-joining automatically after reconnection. */
export function useAuctionRoom(auctionId: string | undefined) {
  const { connected, emit } = useSocket();

  useEffect(() => {
    if (!auctionId || !connected) return;
    emit("auction:watch", auctionId);
    return () => emit("auction:unwatch", auctionId);
  }, [auctionId, connected, emit]);
}
