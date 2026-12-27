"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AnimatedNumber } from "@/components/MotionPrimitives";

type Sentiment = "Bullish" | "Bearish" | "Neutral";

type SentimentData = {
  sentiment: Sentiment;
  score: number;
  summary: string;
  drivers: string[];
  updatedAt: string;
};

function sentimentStyles(sentiment: Sentiment) {
  switch (sentiment) {
    case "Bullish":
      return {
        badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        bar: "bg-emerald-500",
        dot: "bg-emerald-500",
      };
    case "Bearish":
      return {
        badge: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
        bar: "bg-rose-500",
        dot: "bg-rose-500",
      };
    default:
      return {
        badge: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
        bar: "bg-amber-400",
        dot: "bg-amber-400",
      };
  }
}

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "recently";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function Skeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      <div className="flex items-center justify-between gap-3">
        <div className="h-6 w-24 rounded-full bg-[var(--skeleton)]" />
        <div className="h-4 w-20 rounded bg-[var(--skeleton)]" />
      </div>
      <div className="h-2.5 w-full rounded-full bg-[var(--skeleton)]" />
      <div className="space-y-2">
        <div className="h-4 w-full rounded bg-[var(--skeleton)]" />
        <div className="h-4 w-5/6 rounded bg-[var(--skeleton)]" />
      </div>
      <div className="space-y-2 pt-1">
        <div className="h-3.5 w-4/5 rounded bg-[var(--skeleton)]" />
        <div className="h-3.5 w-3/4 rounded bg-[var(--skeleton)]" />
        <div className="h-3.5 w-2/3 rounded bg-[var(--skeleton)]" />
      </div>
    </div>
  );
}

export default function AiSentimentCard({
  coinId,
  coinName,
}: {
  coinId: string;
  coinName: string;
}) {
  const reduce = useReducedMotion();
  const [data, setData] = useState<SentimentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;

    setLoading(true);
    setError(false);
    setData(null);

    fetch(`/api/sentiment/${encodeURIComponent(coinId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as unknown;
        if (!res.ok) throw new Error("failed");
        if (!json || typeof json !== "object") throw new Error("invalid");
        const r = json as Record<string, unknown>;
        const sentiment = r.sentiment;
        const score = r.score;
        const summary = r.summary;
        const drivers = r.drivers;
        const updatedAt = r.updatedAt;
        if (
          (sentiment !== "Bullish" && sentiment !== "Bearish" && sentiment !== "Neutral") ||
          typeof score !== "number" ||
          !Number.isFinite(score) ||
          typeof summary !== "string" ||
          !Array.isArray(drivers) ||
          typeof updatedAt !== "string"
        ) {
          throw new Error("invalid");
        }
        const clean: SentimentData = {
          sentiment,
          score: Math.max(0, Math.min(100, Math.round(score))),
          summary,
          drivers: drivers.filter((d): d is string => typeof d === "string").slice(0, 3),
          updatedAt,
        };
        if (ignore) return;
        setData(clean);
        setLoading(false);
      })
      .catch((err) => {
        if (ignore || (err instanceof DOMException && err.name === "AbortError")) return;
        setError(true);
        setLoading(false);
      });

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [coinId]);

  const styles = data ? sentimentStyles(data.sentiment) : null;

  return (
    <section className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold">AI Sentiment Analysis</h2>
          <span className="inline-flex items-center rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
            AI
          </span>
        </div>
        {data && !loading && !error && (
          <p className="text-xs text-[var(--muted)]">
            Updated {formatUpdatedAt(data.updatedAt)}
          </p>
        )}
      </div>

      {loading && <Skeleton />}

      {!loading && (error || !data || !styles) && (
        <div className="rounded-lg border border-dashed border-[var(--card-border)] px-4 py-5 text-center">
          <p className="text-sm font-medium text-[var(--foreground)]">
            Sentiment insight unavailable
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            AI analysis for {coinName} couldn&apos;t be loaded right now. Try again later.
          </p>
        </div>
      )}

      {!loading && data && styles && (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-medium ${styles.badge}`}
            >
              <span className={`h-2 w-2 rounded-full ${styles.dot}`} aria-hidden />
              {data.sentiment}
            </span>
            <div className="flex items-baseline gap-1 text-sm">
              <span className="text-[var(--muted)]">Score</span>
              <span className="font-semibold tabular-nums text-[var(--foreground)]">
                <AnimatedNumber value={data.score} format={(n) => `${Math.round(n)}`} />
              </span>
              <span className="text-[var(--muted)]">/100</span>
            </div>
          </div>

          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--skeleton)]"
            role="meter"
            aria-label="Sentiment score"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={data.score}
          >
            <motion.div
              className={`h-full rounded-full ${styles.bar}`}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${data.score}%` }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-[var(--muted)]">
            <span>Bearish</span>
            <span>Neutral</span>
            <span>Bullish</span>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[var(--foreground)]">
            {data.summary}
          </p>

          {data.drivers.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                Key drivers
              </p>
              <ul className="space-y-2">
                {data.drivers.map((driver, index) => (
                  <li key={`${index}-${driver}`} className="flex items-start gap-2 text-sm text-[var(--foreground)]">
                    <span
                      className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot}`}
                      aria-hidden
                    />
                    <span>{driver}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-4 border-t border-[var(--card-border)] pt-3 text-[11px] leading-relaxed text-[var(--muted)]">
            AI-generated insight based on recent news &amp; market data. Not financial advice.
          </p>
        </div>
      )}
    </section>
  );
}
