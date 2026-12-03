"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatMoney } from "@/lib/currency";
import { StaggerContainer, StaggerItem, AnimatedNumber } from "@/components/MotionPrimitives";
import FearGreedGauge from "@/components/FearGreedGauge";
import Spotlight from "@/components/Spotlight";

type Coin = {
  id: string;
  name: string;
  symbol: string;
  image: string;
  current_price: number;
  price_change_percentage_24h: number;
};

type FearGreed = { value: number; classification: string; timestamp: number } | null;
type TrendingCoin = { id: string; name: string; symbol: string; thumb: string; rank: number | null };

export default function MarketOverview({
  coins,
  currency,
}: {
  coins: Coin[];
  currency: string;
}) {
  const [fearGreed, setFearGreed] = useState<FearGreed>(null);
  const [fgError, setFgError] = useState(false);
  const [fgLoading, setFgLoading] = useState(true);
  const [trending, setTrending] = useState<TrendingCoin[]>([]);
  const [trError, setTrError] = useState(false);
  const [trLoading, setTrLoading] = useState(true);
  const [showGainers, setShowGainers] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/fear-greed", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error("fail");
        return r.json();
      })
      .then((data) => {
        if (!cancelled && typeof data?.value === "number") setFearGreed(data);
        else if (!cancelled) setFgError(true);
      })
      .catch(() => { if (!cancelled) setFgError(true); })
      .finally(() => { if (!cancelled) setFgLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/trending", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error("fail");
        return r.json();
      })
      .then((data) => {
        if (!cancelled && Array.isArray(data?.coins)) setTrending(data.coins);
        else if (!cancelled) setTrError(true);
      })
      .catch(() => { if (!cancelled) setTrError(true); })
      .finally(() => { if (!cancelled) setTrLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const valid = coins.filter((c) => typeof c.price_change_percentage_24h === "number" && Number.isFinite(c.price_change_percentage_24h));
  const sorted = [...valid].sort((a, b) => b.price_change_percentage_24h - a.price_change_percentage_24h);
  const gainers = sorted.slice(0, 5);
  const losers = [...sorted].reverse().slice(0, 5);

  function fgColor(v: number) {
    if (v <= 24) return "bg-red-500";
    if (v <= 44) return "bg-orange-500";
    if (v <= 55) return "bg-gray-400";
    if (v <= 75) return "bg-lime-500";
    return "bg-green-500";
  }

  return (
    <div className="relative mb-6 min-w-0">
      {fearGreed && !fgLoading && !fgError && (
        <div
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            backgroundImage: `radial-gradient(60% 80% at 50% 0%, ${fgGlow(fearGreed.value)} 0%, transparent 70%)`,
          }}
          aria-hidden
        />
      )}
      <StaggerContainer className="relative z-10 hidden md:grid md:grid-cols-3 gap-4 min-w-0">
      <StaggerItem className="relative overflow-hidden min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
        <Spotlight />
        <h3 className="mb-2 text-sm font-semibold text-[var(--foreground)]">Fear & Greed</h3>
        {fgLoading ? (
          <div className="space-y-2">
            <div className="h-8 w-20 animate-pulse rounded bg-[var(--skeleton)]" />
            <div className="h-3 w-full animate-pulse rounded bg-[var(--skeleton)]" />
          </div>
        ) : fgError || !fearGreed ? (
          <p className="text-sm text-[var(--muted)]">Unavailable</p>
        ) : (
          <div className="flex flex-col items-center">
            <FearGreedGauge value={fearGreed.value} color={fgHex(fearGreed.value)} />
            <div className="mt-1 flex items-baseline gap-2">
              <AnimatedNumber
                value={fearGreed.value}
                format={(n) => String(Math.round(n))}
                className="text-2xl font-bold"
              />
              <span className="text-sm text-[var(--foreground)]">{fearGreed.classification}</span>
            </div>
            <p className="mt-2 text-xs text-[var(--muted)]">
              Source:{" "}
              <a
                href="https://alternative.me/crypto/fear-and-greed-index/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-[var(--foreground)]"
              >
                alternative.me
              </a>
            </p>
          </div>
        )}
      </StaggerItem>

      <StaggerItem className="relative overflow-hidden min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
        <Spotlight />
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">Top gainers / losers (24h)</h3>
        </div>
        <div className="mb-2 flex gap-1">
          <button
            onClick={() => setShowGainers(true)}
            className={`rounded px-2 py-0.5 text-xs ${showGainers ? "bg-green-600 text-white" : "bg-gray-700 text-[var(--foreground)]"}`}
          >
            Gainers
          </button>
          <button
            onClick={() => setShowGainers(false)}
            className={`rounded px-2 py-0.5 text-xs ${!showGainers ? "bg-red-600 text-white" : "bg-gray-700 text-[var(--foreground)]"}`}
          >
            Losers
          </button>
        </div>
        {(showGainers ? gainers : losers).length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No data</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {(showGainers ? gainers : losers).map((c) => (
              <li key={c.id}>
                <Link href={`/coin/${c.id}`} className="flex items-center gap-2 min-w-0 hover:underline">
                  <span className="flex items-center gap-2 min-w-0">
                    <Image src={c.image} alt={c.name} width={16} height={16} unoptimized className="h-4 w-4 shrink-0 rounded-full" />
                    <span className="truncate uppercase">{c.symbol}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className={`whitespace-nowrap ${c.price_change_percentage_24h >= 0 ? "text-green-500" : "text-red-500"}`}>
                      {c.price_change_percentage_24h >= 0 ? "+" : ""}{c.price_change_percentage_24h.toFixed(2)}%
                    </span>
                    <span className="ml-auto text-xs md:text-sm text-[var(--muted)] whitespace-nowrap shrink-0">{formatMoney(c.current_price, currency)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </StaggerItem>

      <StaggerItem className="relative overflow-hidden min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
        <Spotlight />
        <h3 className="mb-2 text-sm font-semibold text-[var(--foreground)]">Trending</h3>
        {trLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-4 w-full animate-pulse rounded bg-[var(--skeleton)]" />
            ))}
          </div>
        ) : trError ? (
          <p className="text-sm text-[var(--muted)]">Unavailable</p>
        ) : trending.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No data</p>
        ) : (
          <ul className="space-y-1 text-sm">
          {trending.map((c) => (
            <li key={c.id}>
              <Link href={`/coin/${c.id}`} className="flex items-center justify-between gap-2 min-w-0 hover:underline">
                <span className="flex items-center gap-2 min-w-0">
                  <Image src={c.thumb} alt={c.name} width={16} height={16} unoptimized className="h-4 w-4 shrink-0 rounded-full" />
                  <span className="truncate">{c.name}</span>
                  <span className="uppercase text-[var(--muted)] shrink-0">{c.symbol}</span>
                </span>
                {c.rank != null && <span className="text-xs shrink-0 text-[var(--muted)]">#{c.rank}</span>}
              </Link>
            </li>
          ))}
          </ul>
        )}
      </StaggerItem>
    </StaggerContainer>

    <div className="relative z-10 md:hidden space-y-3 min-w-0">
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
          <h3 className="mb-1 text-xs font-semibold text-[var(--foreground)]">Fear & Greed</h3>
          {fgLoading ? (
            <div className="space-y-2">
              <div className="h-6 w-12 animate-pulse rounded bg-[var(--skeleton)]" />
              <div className="h-2 w-full animate-pulse rounded bg-[var(--skeleton)]" />
            </div>
          ) : fgError || !fearGreed ? (
            <p className="text-sm text-[var(--muted)]">Unavailable</p>
          ) : (
            <>
              <div className="mb-1 flex items-baseline gap-2">
                <span className={`text-2xl font-bold ${fgTextColor(fearGreed.value)}`}>{fearGreed.value}</span>
                <span className={`text-xs ${fgTextColor(fearGreed.value)}`}>{fearGreed.classification}</span>
              </div>
              <div className="relative mt-1 h-1.5 w-full rounded bg-[var(--skeleton)]">
                <div
                  className={`absolute top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full ${fgColor(fearGreed.value)}`}
                  style={{ left: `${Math.min(100, Math.max(0, fearGreed.value))}%` }}
                />
                <div className="h-1.5 rounded bg-gradient-to-r from-red-500 via-gray-400 to-green-500 opacity-40" />
              </div>
              <p className="mt-1 text-[11px] text-[var(--muted)]">
                Source:{" "}
                <a
                  href="https://alternative.me/crypto/fear-and-greed-index/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-[var(--foreground)]"
                >
                  alternative.me
                </a>
              </p>
            </>
          )}
        </div>
        <div className="min-w-0 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
          <h3 className="mb-1 text-xs font-semibold text-[var(--foreground)]">Top gainer 24h</h3>
          {gainers.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">No data</p>
          ) : (
            <Link href={`/coin/${gainers[0].id}`} className="block">
              <div className="text-sm font-medium uppercase">{gainers[0].symbol}</div>
              <div className="text-sm font-medium text-green-500">
                +{gainers[0].price_change_percentage_24h.toFixed(2)}%
              </div>
            </Link>
          )}
        </div>
      </div>
      <div className="min-w-0">
        <h3 className="mb-1 text-xs font-semibold text-[var(--foreground)]">Trending</h3>
        <div className="w-full min-w-0 -mx-4 px-4 overflow-x-auto">
          <div className="flex gap-2">
            {trending.map((c) => (
              <Link
                key={c.id}
                href={`/coin/${c.id}`}
                className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[var(--card-border)] px-3 py-1 text-sm"
              >
                <Image src={c.thumb} alt={c.name} width={20} height={20} unoptimized className="h-5 w-5 rounded-full" />
                <span className="uppercase">{c.symbol}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
  );
}

function fgTextColor(v: number) {
  if (v <= 24) return "text-red-500";
  if (v <= 44) return "text-orange-500";
  if (v <= 55) return "text-[var(--muted)]";
  if (v <= 75) return "text-lime-500";
  return "text-green-500";
}

function fgHex(v: number) {
  if (v <= 24) return "#ef4444";
  if (v <= 44) return "#f97316";
  if (v <= 55) return "#9ca3af";
  if (v <= 75) return "#84cc16";
  return "#22c55e";
}

function fgGlow(v: number) {
  if (v <= 24) return "rgba(244, 63, 94, 0.14)";
  if (v <= 44) return "rgba(245, 158, 11, 0.14)";
  return "rgba(16, 185, 129, 0.14)";
}
