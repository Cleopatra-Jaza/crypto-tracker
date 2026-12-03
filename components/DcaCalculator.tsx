"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { formatMoney } from "@/lib/currency";
import { computeDca, type DcaFrequency, type DcaHorizon } from "@/lib/dca";
import { AnimatedNumber } from "@/components/MotionPrimitives";

const HORIZON_DAYS: Record<DcaHorizon, number> = { "30d": 30, "90d": 90, "365d": 365 };
const HORIZONS: { label: string; key: DcaHorizon }[] = [
  { label: "30D", key: "30d" },
  { label: "90D", key: "90d" },
  { label: "1Y", key: "365d" },
];

export default function DcaCalculator({
  coinId,
  currency,
  currentPrice,
}: {
  coinId: string;
  currency: string;
  currentPrice: number | null;
}) {
  const [amount, setAmount] = useState(100);
  const [frequency, setFrequency] = useState<DcaFrequency>("monthly");
  const [horizon, setHorizon] = useState<DcaHorizon>("90d");
  const [prices, setPrices] = useState<[number, number][]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;
    setLoading(true);
    setError(false);
    fetch(
      `/api/coins/${encodeURIComponent(coinId)}?days=${HORIZON_DAYS[horizon]}&currency=${currency}`,
      { cache: "no-store", signal: controller.signal }
    )
      .then((res) => {
        if (!res.ok) throw new Error("failed");
        return res.json();
      })
      .then((data) => {
        if (ignore) return;
        setPrices(Array.isArray(data?.prices) ? data.prices : []);
        setLoading(false);
      })
      .catch(() => {
        if (ignore) return;
        setError(true);
        setLoading(false);
      });
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [coinId, currency, horizon]);

  const result = computeDca({
    amountPerInterval: amount,
    frequency,
    prices,
    currentPrice: currentPrice ?? 0,
  });
  const positive = (result.roiPct ?? 0) >= 0;

  return (
    <section className="mt-6 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">What-If DCA Calculator</h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="text-[var(--muted)]">Investment per interval</span>
            <span className="font-medium tabular-nums">{formatMoney(amount, currency)}</span>
          </div>
          <input
            type="range"
            min={10}
            max={10000}
            step={10}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full accent-green-500"
            aria-label="Investment per interval"
          />

          <div className="mt-3 mb-1 text-sm text-[var(--muted)]">Frequency</div>
          <div className="flex gap-1">
            {(["weekly", "monthly"] as DcaFrequency[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFrequency(f)}
                aria-pressed={frequency === f}
                className={`relative min-h-9 flex-1 rounded-lg px-3 py-1 text-sm capitalize md:min-h-0 ${
                  frequency === f ? "text-black" : "border border-[var(--input-border)]"
                }`}
              >
                {frequency === f && (
                  <motion.span
                    layoutId="dca-freq-pill"
                    className="absolute inset-0 rounded-lg bg-green-500"
                    transition={{ type: "spring", stiffness: 350, damping: 30 }}
                  />
                )}
                <span className="relative z-10">{f === "weekly" ? "Weekly" : "Monthly"}</span>
              </button>
            ))}
          </div>

          <div className="mt-3 mb-1 text-sm text-[var(--muted)]">Time horizon</div>
          <div className="flex gap-1">
            {HORIZONS.map((h) => (
              <button
                key={h.key}
                type="button"
                onClick={() => setHorizon(h.key)}
                aria-pressed={horizon === h.key}
                className={`relative min-h-9 flex-1 rounded-lg px-3 py-1 text-sm md:min-h-0 ${
                  horizon === h.key ? "text-black" : "border border-[var(--input-border)]"
                }`}
              >
                {horizon === h.key && (
                  <motion.span
                    layoutId="dca-horizon-pill"
                    className="absolute inset-0 rounded-lg bg-green-500"
                    transition={{ type: "spring", stiffness: 350, damping: 30 }}
                  />
                )}
                <span className="relative z-10">{h.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-[var(--card-border)] p-3">
            <div className="text-xs text-[var(--muted)]">Total invested</div>
            <div className="text-base font-semibold tabular-nums">
              <AnimatedNumber value={result.totalInvested} format={(n) => formatMoney(n, currency)} />
            </div>
          </div>
          <div className="rounded-lg border border-[var(--card-border)] p-3">
            <div className="text-xs text-[var(--muted)]">Coins accumulated</div>
            <div className="text-base font-semibold tabular-nums">
              {loading ? (
                "—"
              ) : (
                <AnimatedNumber
                  value={result.coins}
                  format={(n) => n.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                />
              )}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--card-border)] p-3">
            <div className="text-xs text-[var(--muted)]">Current value</div>
            <div className="text-base font-semibold tabular-nums">
              <AnimatedNumber value={result.currentValue} format={(n) => formatMoney(n, currency)} />
            </div>
          </div>
          <div className="rounded-lg border border-[var(--card-border)] p-3">
            <div className="text-xs text-[var(--muted)]">ROI</div>
            <div
              className={`text-base font-semibold tabular-nums ${
                positive ? "text-green-700 dark:text-green-500" : "text-red-700 dark:text-red-500"
              }`}
            >
              {loading ? (
                "—"
              ) : (
                <AnimatedNumber
                  value={result.roiPct ?? 0}
                  format={(n) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`}
                />
              )}
            </div>
            <div
              className={`text-xs tabular-nums ${
                positive ? "text-green-700 dark:text-green-500" : "text-red-700 dark:text-red-500"
              }`}
            >
              {loading ? "" : `${result.profit >= 0 ? "+" : ""}${formatMoney(result.profit, currency)}`}
            </div>
          </div>
        </div>
      </div>

      {loading && <p className="mt-2 text-xs text-[var(--muted)]">Loading historical prices…</p>}
      {error && (
        <p className="mt-2 text-xs text-red-700 dark:text-red-500">
          Could not load historical prices for this range.
        </p>
      )}
      {!loading && !error && prices.length === 0 && (
        <p className="mt-2 text-xs text-[var(--muted)]">No historical data available.</p>
      )}
    </section>
  );
}