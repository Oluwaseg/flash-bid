"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  LockKeyhole,
  Mail,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { authApi, toApiError } from "@/lib/api";
import { queryKeys } from "@/lib/queries";
import type { User } from "@/lib/types";
import { useAuthStore, useUIStore } from "@/store";

type Mode = "login" | "register";

export function AuthForm({ mode }: { mode: Mode }) {
  const isLogin = mode === "login";
  const router = useRouter();
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);
  const pushToast = useUIStore((state) => state.pushToast);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<{
    message: string;
    code: string;
  } | null>(null);

  const mutation = useMutation<User, Error, void>({
    mutationFn: () =>
      isLogin
        ? authApi.login(email.trim(), password)
        : authApi.register(email.trim(), password, displayName.trim()),
    onSuccess: (user) => {
      setUser(user);
      queryClient.setQueryData(queryKeys.me.session, user);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.root,
      });
      pushToast({
        kind: "success",
        title: isLogin ? "Welcome back" : "Account created",
        description: `You have ${new Intl.NumberFormat("en-US").format(user.credits)} credits to bid with.`,
      });
      router.push("/me");
      router.refresh();
    },
    onError: (error) => {
      const normalized = toApiError(error);
      setServerError({ message: normalized.message, code: normalized.code });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);
    const found: Record<string, string> = {};

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      found.email = "Enter a valid email address.";
    if (password.length < 8)
      found.password = "Password must be at least 8 characters.";
    if (!isLogin && displayName.trim().length < 2)
      found.displayName = "Use at least 2 characters.";

    setErrors(found);
    if (Object.keys(found).length === 0) mutation.mutate();
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <div className="text-center">
        <p className="text-[11px] font-black tracking-[0.25em] text-accent uppercase">
          {isLogin ? "Welcome back" : "Join the floor"}
        </p>
        <h1 className="mt-3 font-display text-5xl uppercase text-ink">
          {isLogin ? "Log in" : "Sign up"}
        </h1>
        <p className="mt-3 text-sm text-muted">
          {isLogin
            ? "Get back to the bidding."
            : "Create an account and get simulated credits to bid."}
        </p>
      </div>

      <form onSubmit={submit} className="panel space-y-4 p-6">
        {!isLogin && (
          <div>
            <label className="field-label" htmlFor="displayName">
              Display name
            </label>
            <div className="relative">
              <UserRound
                className="field-icon absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden
              />
              <input
                id="displayName"
                className="field pl-9"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Bidder name"
                autoComplete="nickname"
                aria-invalid={Boolean(errors.displayName)}
              />
            </div>
            {errors.displayName && (
              <p className="field-error">{errors.displayName}</p>
            )}
          </div>
        )}

        <div>
          <label className="field-label" htmlFor="email">
            Email
          </label>
          <div className="relative">
            <Mail
              className="field-icon absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden
            />
            <input
              id="email"
              type="email"
              className="field pl-9"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
            />
          </div>
          {errors.email && <p className="field-error">{errors.email}</p>}
        </div>

        <div>
          <label className="field-label" htmlFor="password">
            Password
          </label>
          <div className="relative">
            <LockKeyhole
              className="field-icon absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden
            />
            <input
              id="password"
              type="password"
              className="field pl-9"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
              autoComplete={isLogin ? "current-password" : "new-password"}
              aria-invalid={Boolean(errors.password)}
            />
          </div>
          {errors.password && <p className="field-error">{errors.password}</p>}
        </div>

        {serverError && (
          <div className="rounded-lg border border-danger bg-danger-soft p-3">
            <p className="flex items-center gap-2 text-sm font-bold text-danger">
              <AlertTriangle className="size-4" aria-hidden />
              {serverError.code === "UNAUTHORIZED"
                ? "Invalid credentials"
                : "Could not continue"}
            </p>
            <p className="field-error">{serverError.message}</p>
            <p className="mt-1 font-mono text-[10px] text-danger">
              {serverError.code}
            </p>
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="btn-primary w-full"
        >
          {mutation.isPending
            ? "Please wait…"
            : isLogin
              ? "Log in"
              : "Create account"}
          {!mutation.isPending && <ArrowRight className="size-4" aria-hidden />}
        </button>

        <p className="text-center text-xs text-subtle">
          {isLogin ? "New here?" : "Already have an account?"}{" "}
          <Link
            href={isLogin ? "/register" : "/login"}
            className="font-bold text-accent hover:underline"
          >
            {isLogin ? "Create an account" : "Log in"}
          </Link>
        </p>
      </form>

      <div className="panel border-dashed p-4">
        <p className="text-[10px] font-black tracking-[0.2em] text-warm uppercase">
          Demo account
        </p>
        <p className="mt-2 font-mono text-xs text-ink-soft">
          alice@flashbid.dev / password123
        </p>
        <button
          type="button"
          className="btn-secondary mt-3 w-full"
          onClick={() => {
            setEmail("alice@flashbid.dev");
            setPassword("password123");
            setErrors({});
            setServerError(null);
          }}
        >
          Fill demo credentials
        </button>
        <p className="mt-2 text-center text-[11px] text-subtle">
          Also: bob, carol, dave, erin @flashbid.dev
        </p>
      </div>
    </div>
  );
}
