"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CURRENCIES } from "@/lib/currency";
import { useCurrency } from "@/lib/useCurrency";
import { triggerHaptic } from "@/lib/haptics";

export default function CurrencySelect() {
  const [currency, setCurrency] = useCurrency();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0];

  return (
    <div ref={ref} className="relative">
      <motion.button
        type="button"
        onClick={() => {
          triggerHaptic();
          setOpen((o) => !o);
        }}
        whileTap={reduce ? undefined : { scale: 0.97 }}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] px-2 py-1 text-sm"
      >
        {current.label}
      </motion.button>
      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={reduce ? false : { opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 z-50 mt-1 min-w-[6rem] origin-top-right overflow-hidden rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-lg"
          >
            {CURRENCIES.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={c.code === currency}
                  onClick={() => {
                    triggerHaptic();
                    setCurrency(c.code);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded px-2 py-1 text-sm ${
                    c.code === currency ? "bg-[var(--hover-bg)]" : ""
                  }`}
                >
                  {c.label}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}