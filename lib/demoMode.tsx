"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type DemoHolding = {
  id: string;
  coinId: string;
  amount: number;
  buyPrice: number;
  createdAt: string;
  userId: string;
};

export type DemoAlert = {
  id: string;
  coinId: string;
  coinName: string;
  targetPrice: number;
  direction: "above" | "below";
  triggeredAt: string | null;
  createdAt: string;
  notifyEmail: boolean;
};

type DemoModeContextValue = {
  isDemo: boolean;
  ready: boolean;
  enableDemo: () => void;
  disableDemo: () => void;
  holdings: DemoHolding[];
  setHoldings: (next: DemoHolding[] | ((prev: DemoHolding[]) => DemoHolding[])) => void;
  watchlist: string[];
  setWatchlist: (next: string[] | ((prev: string[]) => string[])) => void;
  alerts: DemoAlert[];
  setAlerts: (next: DemoAlert[] | ((prev: DemoAlert[]) => DemoAlert[])) => void;
};

const DEMO_KEY = "demo-mode";
const HOLDINGS_KEY = "demo-holdings";
const WATCHLIST_KEY = "demo-watchlist";
const ALERTS_KEY = "demo-alerts";

const now = new Date();
const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000).toISOString();

const DEFAULT_HOLDINGS: DemoHolding[] = [
  { id: "demo-h-btc", coinId: "bitcoin", amount: 0.15, buyPrice: 42000, createdAt: daysAgo(120), userId: "demo" },
  { id: "demo-h-eth", coinId: "ethereum", amount: 2.5, buyPrice: 2200, createdAt: daysAgo(90), userId: "demo" },
  { id: "demo-h-sol", coinId: "solana", amount: 25, buyPrice: 95, createdAt: daysAgo(60), userId: "demo" },
  { id: "demo-h-link", coinId: "chainlink", amount: 100, buyPrice: 14, createdAt: daysAgo(45), userId: "demo" },
];

const DEFAULT_WATCHLIST: string[] = ["bitcoin", "ethereum", "solana"];

const DEFAULT_ALERTS: DemoAlert[] = [
  {
    id: "demo-a-1",
    coinId: "bitcoin",
    coinName: "Bitcoin",
    targetPrice: 120000,
    direction: "above",
    triggeredAt: null,
    createdAt: daysAgo(7),
    notifyEmail: false,
  },
  {
    id: "demo-a-2",
    coinId: "ethereum",
    coinName: "Ethereum",
    targetPrice: 1800,
    direction: "below",
    triggeredAt: null,
    createdAt: daysAgo(3),
    notifyEmail: false,
  },
];

const DemoModeContext = createContext<DemoModeContextValue | null>(null);

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newDemoHoldingId() {
  return uid("demo-h");
}

export function newDemoAlertId() {
  return uid("demo-a");
}

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const [isDemo, setIsDemo] = useState(false);
  const [ready, setReady] = useState(false);
  const [holdings, setHoldingsState] = useState<DemoHolding[]>(DEFAULT_HOLDINGS);
  const [watchlist, setWatchlistState] = useState<string[]>(DEFAULT_WATCHLIST);
  const [alerts, setAlertsState] = useState<DemoAlert[]>(DEFAULT_ALERTS);

  useEffect(() => {
    try {
      const on = localStorage.getItem(DEMO_KEY) === "1";
      setIsDemo(on);
      if (on) {
        setHoldingsState(readJson<DemoHolding[]>(HOLDINGS_KEY, DEFAULT_HOLDINGS));
        setWatchlistState(readJson<string[]>(WATCHLIST_KEY, DEFAULT_WATCHLIST));
        setAlertsState(readJson<DemoAlert[]>(ALERTS_KEY, DEFAULT_ALERTS));
      } else {
        // keep defaults in memory so enabling is instant
        setHoldingsState(readJson<DemoHolding[]>(HOLDINGS_KEY, DEFAULT_HOLDINGS));
        setWatchlistState(readJson<string[]>(WATCHLIST_KEY, DEFAULT_WATCHLIST));
        setAlertsState(readJson<DemoAlert[]>(ALERTS_KEY, DEFAULT_ALERTS));
      }
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    writeJson(HOLDINGS_KEY, holdings);
  }, [holdings, ready]);

  useEffect(() => {
    if (!ready) return;
    writeJson(WATCHLIST_KEY, watchlist);
  }, [watchlist, ready]);

  useEffect(() => {
    if (!ready) return;
    writeJson(ALERTS_KEY, alerts);
  }, [alerts, ready]);

  const enableDemo = useCallback(() => {
    try {
      localStorage.setItem(DEMO_KEY, "1");
      // Seed local watchlist for the home page's existing unsigned flow.
      localStorage.setItem("watchlist", JSON.stringify(DEFAULT_WATCHLIST));
    } catch {}
    setHoldingsState(DEFAULT_HOLDINGS);
    setWatchlistState(DEFAULT_WATCHLIST);
    setAlertsState(DEFAULT_ALERTS);
    setIsDemo(true);
  }, []);

  const disableDemo = useCallback(() => {
    try {
      localStorage.removeItem(DEMO_KEY);
    } catch {}
    setIsDemo(false);
  }, []);

  const setHoldings = useCallback((next: DemoHolding[] | ((prev: DemoHolding[]) => DemoHolding[])) => {
    setHoldingsState((prev) => (typeof next === "function" ? next(prev) : next));
  }, []);
  const setWatchlist = useCallback((next: string[] | ((prev: string[]) => string[])) => {
    setWatchlistState((prev) => (typeof next === "function" ? next(prev) : next));
  }, []);
  const setAlerts = useCallback((next: DemoAlert[] | ((prev: DemoAlert[]) => DemoAlert[])) => {
    setAlertsState((prev) => (typeof next === "function" ? next(prev) : next));
  }, []);

  const value = useMemo(
    () => ({ isDemo, ready, enableDemo, disableDemo, holdings, setHoldings, watchlist, setWatchlist, alerts, setAlerts }),
    [isDemo, ready, enableDemo, disableDemo, holdings, setHoldings, watchlist, setWatchlist, alerts, setAlerts]
  );

  return <DemoModeContext.Provider value={value}>{children}</DemoModeContext.Provider>;
}

export function useDemoMode() {
  const ctx = useContext(DemoModeContext);
  if (!ctx) throw new Error("useDemoMode must be used within DemoModeProvider");
  return ctx;
}
