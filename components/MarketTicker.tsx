"use client";

import { useRef } from "react";
import Link from "next/link";
import {
  motion,
  useMotionValue,
  useAnimationFrame,
  useReducedMotion,
} from "framer-motion";
import { formatMoney } from "@/lib/currency";

type TickerCoin = {
  id: string;
  name: string;
  symbol: string;
  current_price: number;
  price_change_percentage_24h: number | null;
};

export default function MarketTicker({
  coins,
  currency,
}: {
  coins: TickerCoin[];
  currency: string;
}) {
  const reduce = useReducedMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const x = useMotionValue(0);

  useAnimationFrame((_, delta) => {
    if (reduce || paused.current) return;
    const el = wrapRef.current;
    if (!el) return;
    const half = el.scrollWidth / 2;
    if (!half) return;
    let next = x.get() - (delta / 1000) * 60; // ~60px/s
    if (next <= -half) next += half;
    x.set(next);
  });

  if (coins.length === 0) return null;
  const items = [...coins, ...coins];

  return (
    <div
      ref={wrapRef}
      className="relative mb-4 overflow-hidden rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] py-1.5"
      onMouseEnter={() => {
        paused.current = true;
      }}
      onMouseLeave={() => {
        paused.current = false;
      }}
      onTouchStart={() => {
        paused.current = true;
      }}
      onTouchEnd={() => {
        paused.current = false;
      }}
      aria-label="Live market ticker"
    >
      <motion.div
        className="flex w-max gap-6 whitespace-nowrap px-4"
        style={reduce ? undefined : { x }}
      >
        {items.map((c, i) => {
          const up = (c.price_change_percentage_24h ?? 0) >= 0;
          return (
            <Link
              key={`${c.id}-${i}`}
              href={`/coin/${c.id}`}
              className="flex items-center gap-2 text-sm"
            >
              <span className="font-medium">{c.symbol.toUpperCase()}</span>
              <span className="tabular-nums text-[var(--muted)]">
                {formatMoney(c.current_price, currency)}
              </span>
              <span
                className={`rounded px-1 text-xs tabular-nums ${
                  up
                    ? "bg-green-500/15 text-green-700 dark:text-green-500"
                    : "bg-red-500/15 text-red-700 dark:text-red-500"
                }`}
              >
                {up ? "+" : ""}
                {(c.price_change_percentage_24h ?? 0).toFixed(2)}%
              </span>
            </Link>
          );
        })}
      </motion.div>
    </div>
  );
}