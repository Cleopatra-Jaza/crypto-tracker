"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useToast } from "@/components/Toast";
import { triggerHaptic } from "@/lib/haptics";

export default function CopySnapshotButton({
  text,
  label = "Copy Snapshot",
}: {
  text: string | (() => string);
  label?: string;
}) {
  const toast = useToast();
  const reduce = useReducedMotion();

  async function copy() {
    const value = typeof text === "function" ? text() : text;
    try {
      await navigator.clipboard.writeText(value);
      triggerHaptic();
      toast.push("Snapshot copied to clipboard");
    } catch {
      toast.push("Could not copy snapshot", "error");
    }
  }

  return (
    <motion.button
      type="button"
      onClick={copy}
      whileTap={reduce ? undefined : { scale: 0.97 }}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--input-border)] px-3 py-1.5 text-sm transition hover:shadow-lg hover:shadow-green-500/20"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden>
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15V5a2 2 0 0 1 2-2h10" />
      </svg>
      {label}
    </motion.button>
  );
}