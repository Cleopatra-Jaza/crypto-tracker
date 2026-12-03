"use client";

import { useEffect, useState } from "react";
import CommandSearchModal from "@/components/CommandSearchModal";

export default function CommandSearch() {
  const [open, setOpen] = useState(false);
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    try {
      const platform =
        (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
          ?.platform ?? navigator.platform ?? "";
      setIsMac(/mac|iphone|ipad|ipod/i.test(platform));
    } catch {
      setIsMac(false);
    }
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const isK = e.key === "k" || e.key === "K";
      if (!isK) return;
      if (!(e.metaKey || e.ctrlKey)) return;
      // Ignore when the user is typing in a form field.
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      e.preventDefault();
      setOpen((v) => !v);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const modifier = isMac ? "⌘" : "Ctrl";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Search coins (${modifier}+K)`}
        className="flex items-center gap-2 rounded-lg border border-[var(--input-border)] px-3 py-2 text-sm text-[var(--muted)] hover:bg-[var(--hover-bg)]"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-4 w-4 shrink-0"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className="hidden md:inline">Search</span>
        <kbd className="hidden rounded border border-[var(--input-border)] px-1.5 py-0.5 text-xs md:inline">
          {modifier}K
        </kbd>
      </button>
      <CommandSearchModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}