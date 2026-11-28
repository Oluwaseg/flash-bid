"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Gavel,
  ImageIcon,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { auctionsApi, toApiError } from "@/lib/api";
import { formatCredits } from "@/lib/format";
import { queryKeys } from "@/lib/queries";
import type { CreateAuctionInput } from "@/lib/types";
import { useAuthStore, useUIStore } from "@/store";

type Fields = {
  title: string;
  description: string;
  imageUrl: string;
  startingPrice: string;
  minIncrement: string;
  durationSeconds: string;
  extensionThresholdSeconds: string;
  extensionSeconds: string;
};

const INITIAL: Fields = {
  title: "",
  description: "",
  imageUrl: "",
  startingPrice: "100",
  minIncrement: "10",
  durationSeconds: "3600",
  extensionThresholdSeconds: "30",
  extensionSeconds: "30",
};

const DURATIONS = [
  { value: "900", label: "15 minutes" },
  { value: "3600", label: "1 hour" },
  { value: "21600", label: "6 hours" },
  { value: "86400", label: "24 hours" },
];

function validate(fields: Fields): Record<string, string> {
  const errors: Record<string, string> = {};
  const price = Number(fields.startingPrice);
  const increment = Number(fields.minIncrement);
  const threshold = Number(fields.extensionThresholdSeconds);
  const extension = Number(fields.extensionSeconds);

  if (fields.title.trim().length < 3)
    errors.title = "Use at least 3 characters.";
  if (fields.description.trim().length < 10)
    errors.description = "Tell buyers a little more (10+ characters).";
  if (
    fields.imageUrl.trim() &&
    !/^https?:\/\/\S+$/i.test(fields.imageUrl.trim())
  )
    errors.imageUrl = "Enter a valid http(s) image URL.";
  if (!Number.isInteger(price) || price < 1)
    errors.startingPrice = "Enter a whole number of at least 1 credit.";
  if (!Number.isInteger(increment) || increment < 1)
    errors.minIncrement = "Enter a whole number of at least 1 credit.";
  if (!DURATIONS.some((option) => option.value === fields.durationSeconds))
    errors.durationSeconds = "Choose a duration.";
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 300)
    errors.extensionThresholdSeconds = "Use a value from 0 to 300 seconds.";
  if (!Number.isFinite(extension) || extension < 0 || extension > 600)
    errors.extensionSeconds = "Use a value from 0 to 600 seconds.";
  return errors;
}

export function NewAuctionForm() {
  const user = useAuthStore((state) => state.user);
  const authChecked = useAuthStore((state) => state.authChecked);
  const pushToast = useUIStore((state) => state.pushToast);
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();

  const [fields, setFields] = useState<Fields>(INITIAL);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const reset = useCallback(() => {
    setFields(INITIAL);
    setErrors({});
    setServerError(null);
  }, []);

  // Next's client router can keep this component mounted when navigating back
  // to /auctions/new. Reset on every route change so a previous draft never
  // leaks into a fresh listing.
  useEffect(() => {
    if (pathname === "/auctions/new") reset();
  }, [pathname, reset]);

  const mutation = useMutation({
    mutationFn: (input: CreateAuctionInput) => auctionsApi.create(input),
    onSuccess: (auction) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auctions.root });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me.auctions });
      pushToast({
        kind: "success",
        title: "Auction is live!",
        description: auction.title,
      });
      reset();
      router.push(`/auctions/${auction.id}`);
    },
    onError: (error) => setServerError(toApiError(error).message),
  });

  function update(name: keyof Fields, value: string) {
    setFields((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: "" }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);
    const found = validate(fields);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const input: CreateAuctionInput = {
      title: fields.title.trim(),
      description: fields.description.trim(),
      startingPrice: Number(fields.startingPrice),
      minIncrement: Number(fields.minIncrement),
      durationSeconds: Number(fields.durationSeconds),
      extensionThresholdSeconds: Number(fields.extensionThresholdSeconds),
      extensionSeconds: Number(fields.extensionSeconds),
    };
    if (fields.imageUrl.trim()) input.imageUrl = fields.imageUrl.trim();
    mutation.mutate(input);
  }

  if (!authChecked) {
    return <div className="skeleton h-96 rounded-2xl" />;
  }

  if (!user) {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-14 text-center">
        <Gavel className="mx-auto size-9 text-warm" aria-hidden />
        <h1 className="mt-4 font-display text-3xl uppercase text-ink">
          Sellers sign in
        </h1>
        <p className="mt-2 text-sm text-muted">
          Log in with a demo account to list an auction and receive credits.
        </p>
        <Link href="/login" className="btn-primary mt-6">
          Sign in to sell <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    );
  }

  const previewPrice = Number(fields.startingPrice) || 0;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form onSubmit={submit} className="panel space-y-6 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-black tracking-[0.2em] text-accent uppercase">
              Seller console
            </p>
            <h1 className="mt-2 font-display text-4xl uppercase text-ink">
              Create an auction
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted">
              Set your starting price, clock, and anti-sniping rules. You can
              list as any signed-in account.
            </p>
          </div>
          <button type="button" onClick={reset} className="btn-secondary">
            Reset form
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="title">
              Title *
            </label>
            <input
              id="title"
              className="field"
              value={fields.title}
              onChange={(event) => update("title", event.target.value)}
              placeholder="Vintage neon arcade cabinet"
              aria-invalid={Boolean(errors.title)}
            />
            {errors.title && <p className="field-error">{errors.title}</p>}
          </div>

          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="description">
              Description *
            </label>
            <textarea
              id="description"
              className="field min-h-28 resize-none"
              value={fields.description}
              onChange={(event) => update("description", event.target.value)}
              placeholder="Condition, provenance, shipping notes…"
              aria-invalid={Boolean(errors.description)}
            />
            {errors.description && (
              <p className="field-error">{errors.description}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="imageUrl">
              Image URL (optional)
            </label>
            <div className="relative">
              <ImageIcon
                className="field-icon absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden
              />
              <input
                id="imageUrl"
                type="url"
                className="field pl-9"
                value={fields.imageUrl}
                onChange={(event) => update("imageUrl", event.target.value)}
                placeholder="https://images.unsplash.com/…"
                aria-invalid={Boolean(errors.imageUrl)}
              />
            </div>
            <p className="field-hint">
              Leave blank to use the generated listing placeholder.
            </p>
            {errors.imageUrl && (
              <p className="field-error">{errors.imageUrl}</p>
            )}
          </div>

          <div>
            <label className="field-label" htmlFor="startingPrice">
              Starting price *
            </label>
            <input
              id="startingPrice"
              type="number"
              min={1}
              step={1}
              className="field font-mono"
              value={fields.startingPrice}
              onChange={(event) => update("startingPrice", event.target.value)}
              aria-invalid={Boolean(errors.startingPrice)}
            />
            {errors.startingPrice && (
              <p className="field-error">{errors.startingPrice}</p>
            )}
          </div>
          <div>
            <label className="field-label" htmlFor="minIncrement">
              Min increment *
            </label>
            <input
              id="minIncrement"
              type="number"
              min={1}
              step={1}
              className="field font-mono"
              value={fields.minIncrement}
              onChange={(event) => update("minIncrement", event.target.value)}
              aria-invalid={Boolean(errors.minIncrement)}
            />
            {errors.minIncrement && (
              <p className="field-error">{errors.minIncrement}</p>
            )}
          </div>
          <div>
            <label className="field-label" htmlFor="durationSeconds">
              Duration *
            </label>
            <select
              id="durationSeconds"
              className="field"
              value={fields.durationSeconds}
              onChange={(event) =>
                update("durationSeconds", event.target.value)
              }
            >
              {DURATIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-info bg-info-soft p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-info">
            <ShieldCheck className="size-4" aria-hidden /> Anti-sniping
          </p>
          <p className="mt-1 text-xs text-muted">
            A late bid inside the threshold extends the clock — so nobody steals
            a win in the final second. Use 0 to disable.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="threshold">
                Threshold (seconds)
              </label>
              <input
                id="threshold"
                type="number"
                min={0}
                max={300}
                className="field font-mono"
                value={fields.extensionThresholdSeconds}
                onChange={(event) =>
                  update("extensionThresholdSeconds", event.target.value)
                }
                aria-invalid={Boolean(errors.extensionThresholdSeconds)}
              />
              {errors.extensionThresholdSeconds && (
                <p className="field-error">
                  {errors.extensionThresholdSeconds}
                </p>
              )}
            </div>
            <div>
              <label className="field-label" htmlFor="extension">
                Extension (seconds)
              </label>
              <input
                id="extension"
                type="number"
                min={0}
                max={600}
                className="field font-mono"
                value={fields.extensionSeconds}
                onChange={(event) =>
                  update("extensionSeconds", event.target.value)
                }
                aria-invalid={Boolean(errors.extensionSeconds)}
              />
              {errors.extensionSeconds && (
                <p className="field-error">{errors.extensionSeconds}</p>
              )}
            </div>
          </div>
        </div>

        {serverError && (
          <div className="flex items-start gap-2 rounded-lg border border-danger bg-danger-soft p-3 text-sm text-danger">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {serverError}
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="btn-primary w-full"
        >
          {mutation.isPending ? "Publishing…" : "Go live"}
          {!mutation.isPending && <ArrowRight className="size-4" aria-hidden />}
        </button>
      </form>

      <aside className="panel overflow-hidden lg:sticky lg:top-24">
        <p className="border-b border-line px-4 py-3 text-[10px] font-black tracking-[0.2em] text-subtle uppercase">
          Listing preview
        </p>
        <div className="relative aspect-4/3 bg-surface-2">
          {fields.imageUrl && /^https?:\/\/\S+$/i.test(fields.imageUrl) ? (
            // biome-ignore lint/performance/noImgElement: preview of a user-entered remote URL
            <img
              src={fields.imageUrl}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            <div className="art-placeholder grid size-full place-items-center">
              <Gavel className="size-12 text-accent/25" aria-hidden />
            </div>
          )}
        </div>
        <div className="p-4">
          <p className="font-display text-xl text-ink">
            {fields.title || "Your auction title"}
          </p>
          <p className="mt-2 font-mono text-lg font-bold text-accent">
            {formatCredits(previewPrice)} cr
          </p>
          <p className="mt-1 text-xs text-subtle">
            Increment {formatCredits(Number(fields.minIncrement) || 0)} cr ·{" "}
            {DURATIONS.find((option) => option.value === fields.durationSeconds)
              ?.label ?? "1 hour"}
          </p>
        </div>
      </aside>
    </div>
  );
}
