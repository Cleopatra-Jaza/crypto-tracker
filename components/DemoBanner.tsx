"use client";

import Link from "next/link";
import { useDemoMode } from "@/lib/demoMode";

export default function DemoBanner() {
  const { isDemo, disableDemo } = useDemoMode();
  if (!isDemo) return null;

  return (
    <div
      className="sticky top-0 z-50 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-amber-900 backdrop-blur-md dark:text-amber-200"
      role="status"
      aria-live="polite"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          <span className="font-semibold">Viewing Demo Mode</span>
          <span className="text-amber-800/90 dark:text-amber-200/90"> — Sign in to save your real data.</span>
        </p>
        <div className="flex items-center gap-2">
          <Link
            href="/api/auth/signin"
            className="inline-flex min-h-9 items-center rounded-lg border border-amber-500/40 bg-amber-500/20 px-3 py-1 text-sm font-medium hover:bg-amber-500/30"
          >
            Sign in
          </Link>
          <button
            type="button"
            onClick={disableDemo}
            className="inline-flex min-h-9 items-center rounded-lg border border-[var(--input-border)] bg-[var(--card-bg)] px-3 py-1 text-sm text-[var(--foreground)] hover:bg-[var(--hover-bg)]"
          >
            Exit Demo
          </button>
        </div>
      </div>
    </div>
  );
}
