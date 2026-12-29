"use client";

import { useEffect } from "react";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error("[app-error]", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
      <div
        className="w-full rounded-2xl border border-[var(--card-border)] p-8 backdrop-blur-md md:p-10"
        style={{ backgroundColor: "color-mix(in srgb, var(--card-bg) 78%, transparent)" }}
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">Something went wrong</p>
        <h1 className="mt-3 text-2xl font-semibold md:text-3xl">Unable to load this page</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--muted)]">
          An unexpected error occurred. You can try again, or return to the dashboard.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center rounded-lg bg-green-500 px-4 py-2 text-sm font-medium text-black transition-opacity hover:opacity-90"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--input-border)] px-4 py-2 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--hover-bg)]"
          >
            Go to dashboard
          </Link>
        </div>
        {error.digest ? (
          <p className="mt-4 text-[11px] text-[var(--muted)]">Error ID: {error.digest}</p>
        ) : null}
      </div>
    </main>
  );
}
