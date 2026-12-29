"use client";

import { useEffect, useRef, useState } from "react";
import {
  createChart,
  AreaSeries,
  ColorType,
  UTCTimestamp,
  type IChartApi,
} from "lightweight-charts";
import useIsDark from "@/lib/useTheme";
import { formatMoney } from "@/lib/currency";
import { useDemoMode } from "@/lib/demoMode";
import {
  computePortfolioValueSeries,
  summarizePortfolioHistory,
  type PricePoint,
} from "@/lib/portfolioHistory";

type RangeKey = "7d" | "30d" | "90d" | "365d";

const RANGES: { label: string; key: RangeKey }[] = [
  { label: "7D", key: "7d" },
  { label: "30D", key: "30d" },
  { label: "90D", key: "90d" },
  { label: "1Y", key: "365d" },
];

const RANGE_DAYS: Record<RangeKey, number> = { "7d": 7, "30d": 30, "90d": 90, "365d": 365 };

type Point = { time: number; value: number };
type Summary = {
  first: number | null;
  last: number | null;
  changeAbs: number | null;
  changePct: number | null;
};

function validCoinId(id: string): boolean {
  return /^[a-z0-9-]+$/.test(id) && id.length <= 100;
}

export default function PortfolioHistoryChart({ currency }: { currency: string }) {
  const isDark = useIsDark();
  const demo = useDemoMode();
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const [range, setRange] = useState<RangeKey>("30d");
  const [points, setPoints] = useState<Point[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Fetch history whenever the range changes.
  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;
    setLoading(true);
    setError(false);

    async function loadDemo() {
      const days = RANGE_DAYS[range];
      const amountByCoin = new Map<string, number>();
      for (const h of demo.holdings) {
        if (!validCoinId(h.coinId)) continue;
        const amount = Number(h.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        amountByCoin.set(h.coinId, (amountByCoin.get(h.coinId) ?? 0) + amount);
      }
      const coinIds = [...amountByCoin.keys()].slice(0, 50);
      if (coinIds.length === 0) {
        if (ignore) return;
        setPoints([]);
        setSummary(summarizePortfolioHistory([]));
        setLoading(false);
        return;
      }

      const priceSeriesByCoin: Record<string, PricePoint[]> = {};
      for (const coinId of coinIds) {
        try {
          const res = await fetch(
            `/api/coins/${encodeURIComponent(coinId)}?days=${days}&currency=usd`,
            { cache: "no-store", signal: controller.signal }
          );
          if (!res.ok) continue;
          const raw = (await res.json()) as { prices?: PricePoint[] };
          if (Array.isArray(raw?.prices)) {
            priceSeriesByCoin[coinId] = raw.prices;
          }
        } catch {
          // skip unavailable coin series
        }
      }

      if (ignore) return;
      if (Object.keys(priceSeriesByCoin).length === 0) {
        setPoints([]);
        setSummary(summarizePortfolioHistory([]));
        setError(true);
        setLoading(false);
        return;
      }

      const holdingsForCalc = coinIds.map((coinId) => ({
        coinId,
        amount: amountByCoin.get(coinId) ?? 0,
      }));
      const computed = computePortfolioValueSeries(holdingsForCalc, priceSeriesByCoin);
      setPoints(computed);
      setSummary(summarizePortfolioHistory(computed));
      setLoading(false);
    }

    if (demo.isDemo) {
      loadDemo().catch(() => {
        if (ignore) return;
        setError(true);
        setLoading(false);
      });
      return () => {
        ignore = true;
        controller.abort();
      };
    }

    fetch(`/api/portfolio/history?range=${range}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("failed");
        return res.json();
      })
      .then((data) => {
        if (ignore) return;
        setPoints(Array.isArray(data?.points) ? data.points : []);
        setSummary(data?.summary ?? null);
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
  }, [range, demo.isDemo, demo.holdings]);

  // Draw the chart.
  useEffect(() => {
    if (!containerRef.current) return;
    if (points.length === 0) return;

    const chart = createChart(containerRef.current, {
      autoSize: true,
      localization: {
        priceFormatter: (p: number) => formatMoney(p, currency),
      },
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: isDark ? "#9ca3af" : "#374151",
      },
      grid: {
        vertLines: { color: isDark ? "#374151" : "#e5e7eb" },
        horzLines: { color: isDark ? "#374151" : "#e5e7eb" },
      },
      rightPriceScale: {
        borderColor: isDark ? "#374151" : "#d1d5db",
      },
      timeScale: {
        borderColor: isDark ? "#374151" : "#d1d5db",
        timeVisible: false,
        secondsVisible: false,
      },
      crosshair: {
        vertLine: { color: isDark ? "#6b7280" : "#9ca3af" },
        horzLine: { color: isDark ? "#6b7280" : "#9ca3af" },
      },
    });
    chartRef.current = chart;

    const positive = (summary?.changeAbs ?? 0) >= 0;
    const lineColor = positive ? "#22c55e" : "#ef4444";
    const series = chart.addSeries(AreaSeries, {
      lineColor,
      topColor: positive ? "rgba(34,197,94,0.4)" : "rgba(239,68,68,0.4)",
      bottomColor: positive ? "rgba(34,197,94,0)" : "rgba(239,68,68,0)",
    });
    series.setData(
      points.map((p) => ({ time: p.time as UTCTimestamp, value: p.value }))
    );
    chart.timeScale().fitContent();

    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [points, isDark, currency, summary?.changeAbs]);

  const changeAbs = summary?.changeAbs ?? null;
  const changePct = summary?.changePct ?? null;
  const positive = (changeAbs ?? 0) >= 0;

  return (
    <section className="mb-6 min-w-0 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3 md:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold md:text-lg">Historical performance</h2>
          {summary?.last != null && (
            <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
              <span className="text-xl font-bold tabular-nums md:text-2xl">
                {formatMoney(summary.last, currency)}
              </span>
              {changeAbs != null && changePct != null && (
                <span
                  className={`text-sm tabular-nums ${
                    positive ? "text-green-700 dark:text-green-500" : "text-red-700 dark:text-red-500"
                  }`}
                >
                  {positive ? "+" : ""}
                  {formatMoney(changeAbs, currency)} ({positive ? "+" : ""}
                  {changePct.toFixed(2)}%)
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex gap-1">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              aria-pressed={range === r.key}
              className={`min-h-9 rounded-lg border px-3 py-1 text-sm md:min-h-0 ${
                range === r.key
                  ? "border-green-500 bg-green-500 text-black"
                  : "border-[var(--input-border)]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-[220px] w-full animate-pulse rounded bg-[var(--skeleton)] md:h-[280px]" />
      ) : error ? (
        <div className="flex h-[220px] w-full items-center justify-center rounded bg-[var(--card-bg)] md:h-[280px]">
          <p className="text-sm text-red-700 dark:text-red-500">Failed to load history.</p>
        </div>
      ) : points.length === 0 ? (
        <div className="flex h-[220px] w-full items-center justify-center rounded bg-[var(--card-bg)] md:h-[280px]">
          <p className="text-sm text-[var(--muted)]">No history available for your holdings.</p>
        </div>
      ) : (
        <div ref={containerRef} className="h-[220px] w-full min-w-0 md:h-[280px]" />
      )}
    </section>
  );
}
