"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";

import { escapeCsvCell, buildCsv } from "@/lib/csv";
import { useLivePrices } from "@/lib/useLivePrices";
import ImportCsvModal from "@/components/ImportCsvModal";
import PortfolioHistoryChart from "@/components/PortfolioHistoryChart";
import { FadeInUp, StaggerContainer, StaggerItem, AnimatedNumber } from "@/components/MotionPrimitives";
import AllocationDonut from "@/components/AllocationDonut";
import EmptyState, { PortfolioIcon } from "@/components/EmptyState";
import Spotlight from "@/components/Spotlight";
import CopySnapshotButton from "@/components/CopySnapshotButton";
import { useDemoMode, newDemoHoldingId } from "@/lib/demoMode";

type Coin = {
  id: string;
  name: string;
  symbol: string;
  image: string;
  current_price: number;
  market_cap_rank: number | null;
};

type Holding = {
  id: string;
  coinId: string;
  amount: number;
  buyPrice: number;
  createdAt: string;
  userId: string;
};

const money = (n: number) =>
  n.toLocaleString(undefined, { maximumFractionDigits: 2 });

const DONUT_COLORS = [
  "#3b82f6",
  "#22c55e",
  "#f59e0b",
  "#ef4444",
  "#a855f7",
  "#14b8a6",
  "#f97316",
  "#ec4899",
];

export default function PortfolioPage() {
  const demo = useDemoMode();
  const [coins, setCoins] = useState<Coin[]>([]);
  const [realHoldings, setRealHoldings] = useState<Holding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);

  const [coinId, setCoinId] = useState("");
  const [amount, setAmount] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editBuyPrice, setEditBuyPrice] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const [importOpen, setImportOpen] = useState(false);

  const { prices: livePrices, status: liveStatus } = useLivePrices(coins, true);

  const displayCoins = useMemo(() => {
    if (liveStatus !== "live") return coins;
    return coins.map((coin) => {
      const livePrice = livePrices[coin.id];
      if (typeof livePrice === "number") {
        return { ...coin, current_price: livePrice };
      }
      return coin;
    });
  }, [coins, livePrices, liveStatus]);

  const holdings = demo.isDemo ? demo.holdings : realHoldings;
  const setHoldings = demo.isDemo ? demo.setHoldings : setRealHoldings;

  async function loadCoins() {
    try {
      const res = await fetch("/api/coins");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load coins");
      setCoins(data);
    } catch {
      // keep previous coins if refresh fails
    }
  }

  async function loadPortfolio() {
    if (demo.isDemo) {
      setUnauthorized(false);
      setError("");
      return;
    }
    try {
      const res = await fetch("/api/portfolio");
      if (res.status === 401) {
        setUnauthorized(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load portfolio");
      setRealHoldings(data);
      setError("");
      setUnauthorized(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function init() {
      setLoading(true);
      await Promise.all([loadCoins(), loadPortfolio()]);
      if (!cancelled) setLoading(false);
    }
    init();
    const timer = setInterval(loadCoins, 60000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo.isDemo]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setSubmitting(true);
    try {
      const payload = {
        coinId,
        amount: Number(amount),
        buyPrice: Number(buyPrice),
      };
      if (demo.isDemo) {
        demo.setHoldings((prev) => [
          {
            id: newDemoHoldingId(),
            coinId: payload.coinId,
            amount: payload.amount,
            buyPrice: payload.buyPrice,
            createdAt: new Date().toISOString(),
            userId: "demo",
          },
          ...prev,
        ]);
      } else {
        const res = await fetch("/api/portfolio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to add");
        await loadPortfolio();
      }
      setCoinId("");
      setAmount("");
      setBuyPrice("");
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setActionBusy(true);
    try {
      if (demo.isDemo) {
        demo.setHoldings((prev) => prev.filter((h) => h.id !== id));
      } else {
        const res = await fetch(`/api/portfolio/${id}`, { method: "DELETE" });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Failed to delete");
        }
        await loadPortfolio();
      }
      if (editingId === id) setEditingId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSave(id: string) {
    const a = Number(editAmount);
    const b = Number(editBuyPrice);
    if (!Number.isFinite(a) || a <= 0 || !Number.isFinite(b) || b < 0) {
      setError("Invalid amount or buy price (amount > 0, buy price >= 0)");
      return;
    }
    setActionBusy(true);
    setError("");
    try {
      if (demo.isDemo) {
        demo.setHoldings((prev) =>
          prev.map((h) => (h.id === id ? { ...h, amount: a, buyPrice: b } : h))
        );
      } else {
        const res = await fetch(`/api/portfolio/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: a, buyPrice: b }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to update");
        await loadPortfolio();
      }
      setEditingId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setActionBusy(false);
    }
  }

  if (unauthorized && !demo.isDemo) {
    return (
    <main className="mx-auto max-w-4xl w-full min-w-0 px-4 py-6 pb-24 md:px-6 md:py-6 md:pb-0">
      <FadeInUp className="mb-4 flex items-center gap-3">
        <h1 className="text-xl font-medium md:text-3xl md:font-bold">Portfolio</h1>
        {liveStatus === "live" && (
          <span
            className="inline-flex items-center gap-2 rounded-full border border-green-500/30 bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-700 dark:text-green-400"
            title="Live prices from Binance"
            aria-label="Live prices from Binance"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
            </span>
            Live
          </span>
        )}
      </FadeInUp>
        <p className="mb-4 text-[var(--muted)]">Sign in to save and sync your real portfolio across devices.</p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/api/auth/signin"
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--input-border)] px-4 py-2 text-blue-500"
          >
            Sign in
          </Link>
          <button
            type="button"
            onClick={() => { demo.enableDemo(); setUnauthorized(false); }}
            className="inline-flex min-h-11 items-center rounded-lg border border-green-500 bg-green-500 px-4 py-2 font-medium text-black transition hover:shadow-lg hover:shadow-green-500/20"
          >
            Try Live Demo
          </button>
        </div>
        <p className="mt-3 text-sm text-[var(--muted)]">Demo mode uses sample data stored locally in your browser.</p>
      </main>
    );
  }

  const coinMap = new Map(displayCoins.map((c) => [c.id, c]));

  const rows = holdings.map((h) => {
    const coin = coinMap.get(h.coinId);
    if (!coin) {
      return { holding: h, coin: null as Coin | null, available: false };
    }
    const currentPrice = coin.current_price;
    const currentValue = h.amount * currentPrice;
    const cost = h.amount * h.buyPrice;
    const profit = currentValue - cost;
    const profitPercent = cost > 0 ? (profit / cost) * 100 : 0;
    return {
      holding: h,
      coin,
      available: true,
      currentPrice,
      currentValue,
      profit,
      profitPercent,
    };
  });

  const totalValue = rows.reduce(
    (sum, r) => (r.available ? sum + (r as { currentValue: number }).currentValue : sum),
    0
  );
  const totalProfit = rows.reduce(
    (sum, r) => (r.available ? sum + (r as { profit: number }).profit : sum),
    0
  );

  const totalCost = rows.reduce(
    (sum, r) =>
      r.available ? sum + r.holding.amount * r.holding.buyPrice : sum,
    0
  );
  const totalProfitPercent =
    totalCost > 0 ? (totalProfit / totalCost) * 100 : null;

  // allocation by coin
  const allocMap = new Map<string, { name: string; value: number }>();
  for (const r of rows) {
    if (!r.available) continue;
    const coin = (r as { coin: Coin }).coin;
    const cv = (r as { currentValue: number }).currentValue;
    const existing = allocMap.get(coin.id);
    if (existing) existing.value += cv;
    else allocMap.set(coin.id, { name: coin.name, value: cv });
  }
  const alloc = Array.from(allocMap.entries()).map(([id, v]) => ({
    id,
    name: v.name,
    value: v.value,
    percent: totalValue > 0 ? (v.value / totalValue) * 100 : 0,
  }));

  const donutAlloc = (() => {
    if (alloc.length === 0) return [] as { name: string; percent: number; color: string }[];
    const sorted = [...alloc].sort((a, b) => b.value - a.value);
    const top = sorted.slice(0, 7);
    const rest = sorted.slice(7);
    const items = top.map((a, i) => ({
      name: a.name,
      percent: a.percent,
      color: DONUT_COLORS[i % DONUT_COLORS.length],
    }));
    if (rest.length > 0) {
      const restPercent = rest.reduce((s, r) => s + r.percent, 0);
      items.push({ name: "Other", percent: restPercent, color: "#9ca3af" });
    }
    return items;
  })();

  function exportCSV() {
    if (holdings.length === 0) return;
    const lines: string[] = [];
    const header = [
      "Coin",
      "Symbol",
      "Amount",
      "Buy price (USD)",
      "Current price (USD)",
      "Current value (USD)",
      "Profit/Loss (USD)",
      "Profit/Loss (%)",
    ];
    lines.push(header.map((c) => escapeCsvCell(c)).join(","));

    for (const r of rows) {
      const h = r.holding;
      if (!r.available) {
        lines.push(
          [
            escapeCsvCell(h.coinId),
            escapeCsvCell(""),
            escapeCsvCell(String(h.amount)),
            escapeCsvCell(String(h.buyPrice.toFixed(2))),
            escapeCsvCell(""),
            escapeCsvCell(""),
            escapeCsvCell(""),
            escapeCsvCell(""),
          ].join(",")
        );
        continue;
      }
      const coin = r.coin as Coin;
      const currentValue = r.currentValue as number;
      const profit = r.profit as number;
      const profitPercent = r.profitPercent as number;
      lines.push(
        [
          escapeCsvCell(coin.name),
          escapeCsvCell(coin.symbol),
          escapeCsvCell(String(h.amount)),
          escapeCsvCell(String(h.buyPrice.toFixed(2))),
          escapeCsvCell(String(coin.current_price.toFixed(2))),
          escapeCsvCell(String(currentValue.toFixed(2))),
          escapeCsvCell(String(profit.toFixed(2))),
          escapeCsvCell(String(profitPercent.toFixed(2))),
        ].join(",")
      );
    }

    const d = new Date();
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    lines.push(
      [
        escapeCsvCell("Total"),
        escapeCsvCell(""),
        escapeCsvCell(""),
        escapeCsvCell(""),
        escapeCsvCell(""),
        escapeCsvCell(String(totalValue.toFixed(2))),
        escapeCsvCell(String(totalProfit.toFixed(2))),
        escapeCsvCell(""),
      ].join(",")
    );

    const csv = buildCsv(lines);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `crypto-portfolio-${dateStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const donutSegments = donutAlloc.reduce<{ name: string; percent: number; color: string; offset: number }[]>(
    (acc, d) => {
      const offset = acc.length === 0 ? 0 : acc[acc.length - 1].offset + acc[acc.length - 1].percent;
      acc.push({ ...d, offset });
      return acc;
    },
    []
  );

  return (
    <main className="mx-auto max-w-4xl w-full min-w-0 px-4 py-6 pb-24 md:px-6 md:py-6 md:pb-0">
      <FadeInUp className="mb-4 flex items-center gap-3">
        <h1 className="text-xl font-medium md:text-3xl md:font-bold">Portfolio</h1>
        {liveStatus === "live" && (
          <span
            className="inline-flex items-center gap-2 rounded-full border border-green-500/30 bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-700 dark:text-green-400"
            title="Live prices from Binance"
            aria-label="Live prices from Binance"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
            </span>
            Live
          </span>
        )}
      </FadeInUp>

      {loading && <p>Loading...</p>}
      {error && <p className="text-red-700 dark:text-red-500">Error: {error}</p>}

      <StaggerContainer className="mb-4 grid grid-cols-2 gap-2 md:hidden">
        <StaggerItem className="relative overflow-hidden min-w-0 rounded border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
          <Spotlight />
          <div className="text-xs text-[var(--muted)]">Total value</div>
          <div className="break-words text-lg font-medium tabular-nums">
            $<AnimatedNumber value={totalValue} format={money} />
          </div>
        </StaggerItem>
        <StaggerItem className="relative overflow-hidden min-w-0 rounded border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
          <Spotlight />
          <div className="text-xs text-[var(--muted)]">Total profit/loss</div>
          <div
            className={`break-words text-lg font-medium tabular-nums ${
              totalProfit >= 0 ? "text-green-700 dark:text-green-500" : "text-red-700 dark:text-red-500"
            }`}
          >
            ${money(totalProfit)}
          </div>
          {totalProfitPercent != null && (
            <div
              className={`text-xs ${
                totalProfit >= 0 ? "text-green-700 dark:text-green-500" : "text-red-700 dark:text-red-500"
              }`}
            >
              {totalProfitPercent >= 0 ? "+" : ""}
              {totalProfitPercent.toFixed(2)}%
            </div>
          )}
        </StaggerItem>
      </StaggerContainer>

      <div className="mb-4 flex flex-wrap gap-2 md:hidden">
        <button
          onClick={exportCSV}
          disabled={holdings.length === 0}
          className="min-h-11 flex-1 rounded-lg border border-[var(--input-border)] px-4 py-2 disabled:opacity-50"
        >
          Export CSV
        </button>
        <button
          onClick={() => setImportOpen(true)}
          className="min-h-11 flex-1 rounded-lg border border-[var(--input-border)] px-4 py-2"
        >
          Import CSV
        </button>
        <CopySnapshotButton
          text={() => {
            const href = typeof window !== "undefined" ? window.location.href : "";
            const roi =
              totalProfitPercent != null
                ? `${totalProfitPercent >= 0 ? "+" : ""}${totalProfitPercent.toFixed(2)}%`
                : "â€”";
            return `My crypto portfolio: $${money(totalValue)} Â· ROI ${roi} Â· ${href}`;
          }}
        />
      </div>

      <div className="mb-4 hidden flex-wrap items-center gap-6 md:flex">
        <p>
          <span className="font-semibold">Total value: </span>
          $<AnimatedNumber value={totalValue} format={money} />
        </p>
        <p className={totalProfit >= 0 ? "text-green-700 dark:text-green-500" : "text-red-700 dark:text-red-500"}>
          <span className="font-semibold text-inherit">Total profit/loss: </span>
          ${money(totalProfit)}
        </p>
        <button
          onClick={exportCSV}
          disabled={holdings.length === 0}
          className="rounded-lg border border-[var(--input-border)] px-4 py-2 disabled:opacity-50"
        >
          Export CSV
        </button>
        <button
          onClick={() => setImportOpen(true)}
          className="rounded-lg border border-[var(--input-border)] px-4 py-2"
        >
          Import CSV
        </button>
        <CopySnapshotButton
          text={() => {
            const href = typeof window !== "undefined" ? window.location.href : "";
            const roi =
              totalProfitPercent != null
                ? `${totalProfitPercent >= 0 ? "+" : ""}${totalProfitPercent.toFixed(2)}%`
                : "â€”";
            return `My crypto portfolio: $${money(totalValue)} Â· ROI ${roi} Â· ${href}`;
          }}
        />
      </div>

      <FadeInUp>
        <PortfolioHistoryChart currency="usd" />
      </FadeInUp>

      <form
        id="add-holding"
        onSubmit={handleAdd}
        className="mb-6 grid grid-cols-1 gap-3 md:flex md:flex-wrap md:gap-2"
      >
        <select
          value={coinId}
          onChange={(e) => setCoinId(e.target.value)}
          className="min-h-11 w-full rounded-lg border border-[var(--input-border)] bg-transparent p-2 text-base md:min-h-0 md:w-auto md:text-sm"
          required
        >
          <option value="">Select coin</option>
          {coins.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.symbol.toUpperCase()})
            </option>
          ))}
        </select>
        <input
          type="number"
          step="any"
          placeholder="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="min-h-11 w-full rounded-lg border border-[var(--input-border)] bg-transparent p-2 text-base md:min-h-0 md:w-auto md:text-sm"
          required
        />
        <input
          type="number"
          step="any"
          placeholder="Buy price (USD)"
          value={buyPrice}
          onChange={(e) => setBuyPrice(e.target.value)}
          className="min-h-11 w-full rounded-lg border border-[var(--input-border)] bg-transparent p-2 text-base md:min-h-0 md:w-auto md:text-sm"
          required
        />
        <button
          type="submit"
          disabled={submitting}
          className="min-h-11 w-full rounded-lg border border-[var(--input-border)] px-4 py-2 transition hover:shadow-lg hover:shadow-green-500/20 md:min-h-0 md:w-auto"
        >
          Add
        </button>
      </form>
      {formError && <p className="mb-4 text-red-700 dark:text-red-500">{formError}</p>}

      {!loading && holdings.length === 0 && !unauthorized && (
        <div className="mb-4">
          <EmptyState
            icon={<PortfolioIcon />}
            title={demo.isDemo ? "Demo portfolio is empty" : "No holdings yet"}
            description={demo.isDemo
              ? "Add a coin above to see demo portfolio stats, charts, and allocation update in real time."
              : "Add your first coin above to start tracking value, profit and loss, and allocation over time."}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  onClick={() =>
                    document
                      .getElementById("add-holding")
                      ?.scrollIntoView({ behavior: "smooth", block: "center" })
                  }
                  className="rounded-lg border border-green-500 bg-green-500 px-4 py-2 text-sm text-black transition hover:shadow-lg hover:shadow-green-500/20"
                >
                  Add a holding
                </button>
                {!demo.isDemo && (
                  <button
                    onClick={() => demo.enableDemo()}
                    className="rounded-lg border border-[var(--input-border)] px-4 py-2 text-sm text-[var(--foreground)] transition hover:bg-[var(--hover-bg)]"
                  >
                    Try Live Demo
                  </button>
                )}
              </div>
            }
          />
        </div>
      )}

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-[var(--card-border)]">
              <th className="p-3">Coin</th>
              <th className="p-3 text-right">Amount</th>
              <th className="p-3 text-right">Buy price</th>
              <th className="p-3 text-right">Current price</th>
              <th className="p-3 text-right">Current value</th>
              <th className="p-3 text-right">P/L USD</th>
              <th className="p-3 text-right">P/L %</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const h = r.holding;
              const editing = editingId === h.id;
              if (!r.available) {
                return (
                  <tr key={h.id} className="border-b border-[var(--card-border)]">
                    <td className="p-3">{h.coinId}</td>
                    <td className="p-3 text-right">
                      {editing ? (
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="w-24 rounded border border-[var(--input-border)] bg-transparent p-1 text-right"
                        />
                      ) : (
                        money(h.amount)
                      )}
                    </td>
                    <td className="p-3 text-right">
                      {editing ? (
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={editBuyPrice}
                          onChange={(e) => setEditBuyPrice(e.target.value)}
                          className="w-24 rounded border border-[var(--input-border)] bg-transparent p-1 text-right"
                        />
                      ) : (
                        `$${money(h.buyPrice)}`
                      )}
                    </td>
                    <td className="p-3 text-right text-[var(--muted)]">
                      price unavailable
                    </td>
                    <td className="p-3 text-right">â€”</td>
                    <td className="p-3 text-right">â€”</td>
                    <td className="p-3 text-right">â€”</td>
                    <td className="p-3">
                      <div className="flex gap-1">
                        {editing ? (
                          <>
                            <button
                              onClick={() => handleSave(h.id)}
                              disabled={actionBusy}
                              className="rounded-lg border border-[var(--input-border)] px-2 py-1"
                            >
                              Save
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              disabled={actionBusy}
                              className="rounded-lg border border-[var(--input-border)] px-2 py-1"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setEditingId(h.id);
                                setEditAmount(String(h.amount));
                                setEditBuyPrice(String(h.buyPrice));
                              }}
                              disabled={actionBusy || editingId !== null}
                              className="rounded-lg border border-[var(--input-border)] px-2 py-1"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDelete(h.id)}
                              disabled={actionBusy}
                              className="rounded-lg border border-[var(--input-border)] px-2 py-1"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              }
              const rr = r as {
                coin: Coin;
                currentPrice: number;
                currentValue: number;
                profit: number;
                profitPercent: number;
              };
              return (
                <tr key={h.id} className="border-b border-[var(--card-border)]">
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <Image
                        src={rr.coin.image}
                        alt={rr.coin.name}
                        width={24}
                        height={24}
                        unoptimized
                        className="h-6 w-6"
                      />
                      <span className="font-medium">{rr.coin.name}</span>
                      <span className="text-sm uppercase text-[var(--muted)]">
                        {rr.coin.symbol}
                      </span>
                    </div>
                  </td>
                  <td className="p-3 text-right">
                    {editing ? (
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        className="w-24 rounded border border-[var(--input-border)] bg-transparent p-1 text-right"
                      />
                    ) : (
                      money(h.amount)
                    )}
                  </td>
                  <td className="p-3 text-right">
                    {editing ? (
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={editBuyPrice}
                        onChange={(e) => setEditBuyPrice(e.target.value)}
                        className="w-24 rounded border border-[var(--input-border)] bg-transparent p-1 text-right"
                      />
                    ) : (
                      `$${money(h.buyPrice)}`
                    )}
                  </td>
                  <td className="p-3 text-right">${money(rr.currentPrice)}</td>
                  <td className="p-3 text-right">${money(rr.currentValue)}</td>
                  <td
                    className={`p-3 text-right ${
                      rr.profit >= 0 ? "text-green-700 dark:text-green-500" : "text-red-700 dark:text-red-500"
                    }`}
                  >
                    ${money(rr.profit)}
                  </td>
                  <td
                    className={`p-3 text-right ${
                      rr.profitPercent >= 0 ? "text-green-700 dark:text-green-500" : "text-red-700 dark:text-red-500"
                    }`}
                  >
                    {rr.profitPercent.toFixed(2)}%
                  </td>
                  <td className="p-3">
                    <div className="flex gap-1">
                      {editing ? (
                        <>
                          <button
                            onClick={() => handleSave(h.id)}
                            disabled={actionBusy}
                            className="rounded-lg border border-[var(--input-border)] px-2 py-1"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            disabled={actionBusy}
                            className="rounded-lg border border-[var(--input-border)] px-2 py-1"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              setEditingId(h.id);
                              setEditAmount(String(h.amount));
                              setEditBuyPrice(String(h.buyPrice));
                            }}
                            disabled={actionBusy || editingId !== null}
                            className="rounded-lg border border-[var(--input-border)] px-2 py-1"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(h.id)}
                            disabled={actionBusy}
                            className="rounded-lg border border-[var(--input-border)] px-2 py-1"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 md:hidden">
        {rows.map((r) => {
          const h = r.holding;
          const editing = editingId === h.id;
          if (!r.available) {
            return (
              <div key={h.id} className="flex flex-col gap-2 rounded-xl border border-[var(--card-border)] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="h-8 w-8 shrink-0 rounded-full bg-[var(--skeleton)]" />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{h.coinId}</div>
                      <div className="text-xs uppercase text-[var(--muted)]">â€”</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm text-[var(--muted)]">price unavailable</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <div className="text-xs text-[var(--muted)]">Amount</div>
                    {editing ? (
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        className="min-h-11 w-full rounded border border-[var(--input-border)] bg-transparent p-2 text-base"
                      />
                    ) : (
                      <div className="font-medium">{money(h.amount)}</div>
                    )}
                  </div>
                  <div>
                    <div className="text-xs text-[var(--muted)]">Buy price</div>
                    {editing ? (
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={editBuyPrice}
                        onChange={(e) => setEditBuyPrice(e.target.value)}
                        className="min-h-11 w-full rounded border border-[var(--input-border)] bg-transparent p-2 text-base"
                      />
                    ) : (
                      <div className="font-medium">${money(h.buyPrice)}</div>
                    )}
                  </div>
                  <div className="col-span-2">
                    <div className="text-xs text-[var(--muted)]">Current price</div>
                    <div className="text-[var(--muted)]">price unavailable</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {editing ? (
                    <>
                      <button
                        onClick={() => handleSave(h.id)}
                        disabled={actionBusy}
                        className="min-h-11 rounded-lg border border-[var(--input-border)] px-2 py-1"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        disabled={actionBusy}
                        className="min-h-11 rounded-lg border border-[var(--input-border)] px-2 py-1"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          setEditingId(h.id);
                          setEditAmount(String(h.amount));
                          setEditBuyPrice(String(h.buyPrice));
                        }}
                        disabled={actionBusy || editingId !== null}
                        className="min-h-11 rounded-lg border border-[var(--input-border)] px-2 py-1"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(h.id)}
                        disabled={actionBusy}
                        className="min-h-11 rounded-lg border border-[var(--input-border)] px-2 py-1"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          }
          const rr = r as {
            coin: Coin;
            currentPrice: number;
            currentValue: number;
            profit: number;
            profitPercent: number;
          };
          return (
            <div key={h.id} className="flex flex-col gap-2 rounded-xl border border-[var(--card-border)] p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Image src={rr.coin.image} alt={rr.coin.name} width={32} height={32} unoptimized className="h-8 w-8 shrink-0 rounded-full" />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{rr.coin.name}</div>
                    <div className="text-xs uppercase text-[var(--muted)]">{rr.coin.symbol}</div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-medium tabular-nums">${money(rr.currentValue)}</div>
                  <div className={`text-xs tabular-nums ${rr.profit >= 0 ? "text-green-700 dark:text-green-500" : "text-red-700 dark:text-red-500"}`}>
                    ${money(rr.profit)} ({rr.profitPercent.toFixed(2)}%)
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <div className="text-xs text-[var(--muted)]">Amount</div>
                  {editing ? (
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                      className="min-h-11 w-full rounded border border-[var(--input-border)] bg-transparent p-2 text-base"
                    />
                  ) : (
                    <div className="font-medium">{money(h.amount)}</div>
                  )}
                </div>
                <div>
                  <div className="text-xs text-[var(--muted)]">Buy price</div>
                  {editing ? (
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={editBuyPrice}
                      onChange={(e) => setEditBuyPrice(e.target.value)}
                      className="min-h-11 w-full rounded border border-[var(--input-border)] bg-transparent p-2 text-base"
                    />
                  ) : (
                    <div className="font-medium">${money(h.buyPrice)}</div>
                  )}
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-[var(--muted)]">Current price</div>
                  <div className="font-medium">${money(rr.currentPrice)}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {editing ? (
                  <>
                    <button
                      onClick={() => handleSave(h.id)}
                      disabled={actionBusy}
                      className="min-h-11 rounded-lg border border-[var(--input-border)] px-2 py-1"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      disabled={actionBusy}
                      className="min-h-11 rounded-lg border border-[var(--input-border)] px-2 py-1"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        setEditingId(h.id);
                        setEditAmount(String(h.amount));
                        setEditBuyPrice(String(h.buyPrice));
                      }}
                      disabled={actionBusy || editingId !== null}
                      className="min-h-11 rounded-lg border border-[var(--input-border)] px-2 py-1"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(h.id)}
                      disabled={actionBusy}
                      className="min-h-11 rounded-lg border border-[var(--input-border)] px-2 py-1"
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {alloc.length > 0 && (
        <div className="mt-6">
          <h2 className="mb-2 text-xl font-semibold">Allocation</h2>
          <div className="flex flex-col gap-4 md:flex-row md:items-start">
            {donutAlloc.length > 0 && (
              <div className="flex w-full flex-col items-center gap-3 md:w-auto md:flex-row md:items-center">
                <AllocationDonut
                  segments={donutSegments}
                  totalLabel={`$${Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(totalValue)}`}
                />
                <ul className="w-full space-y-1 text-sm md:w-auto">
                  {donutAlloc.map((d, i) => (
                    <li key={`${d.name}-${i}`} className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: d.color }}
                      />
                      <span className="min-w-0 flex-1 truncate">{d.name}</span>
                      <span className="shrink-0 text-[var(--muted)]">{d.percent.toFixed(2)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ul className="flex-1 space-y-2">
              {alloc.map((a) => (
                <li key={a.id}>
                  <div className="flex items-center justify-between text-sm">
                    <span>{a.name}</span>
                    <span>{a.percent.toFixed(2)}%</span>
                  </div>
                  <div className="h-2 w-full rounded bg-[var(--skeleton)]">
                    <div
                      className="h-2 rounded bg-blue-500"
                      style={{ width: `${a.percent}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <ImportCsvModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        coins={coins}
        onImported={demo.isDemo ? undefined : loadPortfolio}
        onImportRows={demo.isDemo ? (rows) => {
          const next = rows.map((r) => ({
            id: newDemoHoldingId(),
            coinId: r.coinId,
            amount: r.amount,
            buyPrice: r.buyPrice,
            createdAt: r.date ? new Date(r.date).toISOString() : new Date().toISOString(),
            userId: "demo",
          }));
          demo.setHoldings((prev) => [...next, ...prev]);
          return next.length;
        } : undefined}
      />
    </main>
  );
}
