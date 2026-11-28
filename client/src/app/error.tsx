"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="panel mx-auto max-w-lg px-6 py-14 text-center">
      <AlertTriangle className="mx-auto size-9 text-warm" aria-hidden />
      <h1 className="mt-4 font-display text-3xl uppercase text-ink">
        Something broke
      </h1>
      <p className="mt-2 text-sm text-muted">
        The auction floor hit an unexpected error. Try again.
      </p>
      <button type="button" onClick={reset} className="btn-primary mt-6">
        <RefreshCw className="size-4" aria-hidden /> Retry
      </button>
    </div>
  );
}
