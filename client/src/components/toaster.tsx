"use client";

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useEffect } from "react";
import { type Toast, useUIStore } from "@/store";

const ICONS = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
} as const;

const STYLES: Record<Toast["kind"], string> = {
  success: "border-accent bg-accent-soft text-accent",
  error: "border-danger bg-danger-soft text-danger",
  warning: "border-warm bg-warm-soft text-warm",
  info: "border-info bg-info-soft text-info",
};

function ToastRow({ toast }: { toast: Toast }) {
  const dismiss = useUIStore((state) => state.dismissToast);
  const Icon = ICONS[toast.kind];

  useEffect(() => {
    const timeout = window.setTimeout(
      () => dismiss(toast.id),
      toast.kind === "error" ? 7_000 : 4_500,
    );
    return () => window.clearTimeout(timeout);
  }, [dismiss, toast.id, toast.kind]);

  return (
    <output
      className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border px-4 py-3 shadow-2xl shadow-black/40 backdrop-blur-xl ${STYLES[toast.kind]}`}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-5">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-xs leading-5 text-ink-soft">
            {toast.description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => dismiss(toast.id)}
        className="rounded p-0.5 text-muted transition-colors hover:text-ink"
        aria-label="Dismiss notification"
      >
        <X className="size-4" aria-hidden />
      </button>
    </output>
  );
}

export function Toaster() {
  const toasts = useUIStore((state) => state.toasts);

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((toast) => (
        <ToastRow key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
