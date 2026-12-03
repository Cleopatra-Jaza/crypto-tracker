"use client";

import { useEffect, useState } from "react";
import type { FiatPerUsd } from "./fx";

const STORAGE_KEY = "fx:usd";
const LOCAL_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const REFRESH_MS = 5 * 60 * 1000;

type CacheEntry = { rates: FiatPerUsd; time: number };

// Module-level cache shared across all hook instances in the session.
let memory: CacheEntry | null = null;

function readLocal(): CacheEntry | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CacheEntry>;
    if (
      typeof parsed?.time !== "number" ||
      parsed.rates === null ||
      typeof parsed.rates !== "object"
    ) {
      return null;
    }
    if (Date.now() - parsed.time > LOCAL_MAX_AGE_MS) return null;
    return { rates: parsed.rates as FiatPerUsd, time: parsed.time };
  } catch {
    return null;
  }
}

function writeLocal(entry: CacheEntry) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  } catch {}
}

export function useFxRates(): FiatPerUsd | null {
  const [rates, setRates] = useState<FiatPerUsd | null>(() => {
    if (memory) return memory.rates;
    if (typeof window === "undefined") return null;
    const local = readLocal();
    return local ? local.rates : null;
  });

  useEffect(() => {
    let ignore = false;

    const apply = (entry: CacheEntry) => {
      memory = entry;
      writeLocal(entry);
      if (!ignore) setRates(entry.rates);
    };

    const load = async () => {
      try {
        const res = await fetch("/api/fx", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { rates?: FiatPerUsd };
        if (!data?.rates || typeof data.rates !== "object") return;
        apply({ rates: data.rates, time: Date.now() });
      } catch {
        // keep existing rates (memory/local) on failure
      }
    };

    // Seed the module-level cache from localStorage without a synchronous
    // setState (state was already initialized from the same source).
    if (!memory) {
      const local = readLocal();
      if (local) memory = local;
    }

    void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      ignore = true;
      clearInterval(timer);
    };
  }, []);

  return rates;
}