"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0a0a0a] text-[#ededed] antialiased">
        <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
          <div
            className="w-full rounded-2xl border border-[#374151] p-8 backdrop-blur-md md:p-10"
            style={{ backgroundColor: "rgba(31, 41, 55, 0.78)" }}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9ca3af]">
              Something went wrong
            </p>
            <h1 className="mt-3 text-2xl font-semibold md:text-3xl">Crypto Tracker hit an error</h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#9ca3af]">
              An unexpected error occurred. Try again, or go back to the dashboard.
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
                className="inline-flex min-h-11 items-center rounded-lg border border-[#6b7280] px-4 py-2 text-sm font-medium text-[#ededed] transition-colors hover:bg-[#374151]"
              >
                Go to dashboard
              </Link>
            </div>
            {error.digest ? (
              <p className="mt-4 text-[11px] text-[#9ca3af]">Error ID: {error.digest}</p>
            ) : null}
          </div>
        </main>
      </body>
    </html>
  );
}
