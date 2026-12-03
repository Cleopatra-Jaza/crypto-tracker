"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useIsMobile } from "@/lib/useIsMobile";

type SearchResult = {
  id: string;
  name: string;
  symbol: string;
  thumb: string | null;
  rank: number | null;
};

const MIN_QUERY = 2;
const DEBOUNCE_MS = 250;

export default function CommandSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const isMobile = useIsMobile();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ignoreRef = useRef(false);

  // Reset transient state whenever the modal is (re)opened.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults([]);
    setError("");
    setLoading(false);
    setActive(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  // Lock background scroll while the modal is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Debounced search against the shared, cached /api/search route.
  useEffect(() => {
    if (!open) return;
    ignoreRef.current = false;
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY) {
      setResults([]);
      setError("");
      setLoading(false);
      setActive(0);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    setLoading(true);
    setError("");
    timerRef.current = setTimeout(() => {
      fetch(`/api/search?query=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => {
          if (ignoreRef.current) return;
          const coins = Array.isArray(data?.coins) ? (data.coins as SearchResult[]) : [];
          setResults(coins);
          setActive(0);
          setLoading(false);
        })
        .catch((e) => {
          if (ignoreRef.current) return;
          setError(e instanceof Error ? e.message : "Something went wrong");
          setLoading(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      ignoreRef.current = true;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [query, open]);

  // Keep the active option scrolled into view.
  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    const item = list?.children[active] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function openCoin(id: string) {
    onClose();
    router.push(`/coin/${id}`);
  }

  function moveActive(delta: number) {
    if (results.length === 0) return;
    setActive((i) => (i + delta + results.length) % results.length);
  }

  function confirmActive() {
    const chosen = results[active];
    if (chosen) openCoin(chosen.id);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveActive(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      confirmActive();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  const trimmed = query.trim();
  const showEmpty = trimmed.length >= MIN_QUERY && !loading && !error && results.length === 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-end justify-center sm:items-start sm:px-4 sm:pt-[10vh] md:pt-[15vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Search coins"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onMouseDown={onClose}
          />
          <motion.div
            className={
              isMobile
                ? "relative w-full max-h-[85vh] overflow-hidden rounded-t-2xl border-t border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl"
                : "relative w-full max-w-xl overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl"
            }
            initial={isMobile ? { y: "100%" } : reduce ? false : { opacity: 0, scale: 0.96, y: 8 }}
            animate={isMobile ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isMobile ? { y: "100%" } : reduce ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            drag={isMobile ? "y" : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) onClose();
            }}
          >
            {isMobile && (
              <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-[var(--muted)]/40" />
            )}
        <div className="flex items-center gap-3 border-b border-[var(--card-border)] px-4">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-5 w-5 shrink-0 text-[var(--muted)]"
            aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search coin by name or symbol…"
            aria-label="Search coin by name or symbol"
            className="min-h-14 w-full bg-transparent text-base outline-none placeholder:text-[var(--muted)]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="shrink-0 rounded border border-[var(--input-border)] px-1.5 py-0.5 text-xs text-[var(--muted)] hover:bg-[var(--hover-bg)]"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[50vh] overflow-y-auto">
          {trimmed.length < MIN_QUERY ? (
            <p className="px-4 py-6 text-sm text-[var(--muted)]">
              Type at least {MIN_QUERY} characters to search coins.
            </p>
          ) : loading ? (
            <div className="space-y-2 p-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-2 py-2">
                  <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-[var(--skeleton)]" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-4 w-32 animate-pulse rounded bg-[var(--skeleton)]" />
                    <div className="h-3 w-16 animate-pulse rounded bg-[var(--skeleton)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <p className="px-4 py-6 text-sm text-red-700 dark:text-red-500">Search failed: {error}</p>
          ) : showEmpty ? (
            <p className="px-4 py-6 text-sm text-[var(--muted)]">No coins found.</p>
          ) : (
            <ul ref={listRef} role="listbox" aria-label="Coin results" className="p-2">
              {results.map((r, i) => {
                const selected = i === active;
                return (
                  <li key={r.id} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onClick={() => openCoin(r.id)}
                      className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left ${
                        selected ? "bg-[var(--hover-bg)]" : ""
                      }`}
                    >
                      {r.thumb ? (
                        <Image
                          src={r.thumb}
                          alt={r.name}
                          width={32}
                          height={32}
                          unoptimized
                          className="h-8 w-8 shrink-0 rounded-full"
                        />
                      ) : (
                        <div className="h-8 w-8 shrink-0 rounded-full bg-[var(--skeleton)]" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{r.name}</div>
                        <div className="truncate text-xs uppercase text-[var(--muted)]">{r.symbol}</div>
                      </div>
                      {r.rank != null && (
                        <span className="shrink-0 text-xs text-[var(--muted)]">#{r.rank}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-[var(--card-border)] px-4 py-2 text-xs text-[var(--muted)]">
          <span className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                moveActive(-1);
                inputRef.current?.focus();
              }}
              disabled={results.length === 0}
              aria-label="Previous result"
              className="rounded border border-[var(--input-border)] px-1.5 py-0.5 hover:bg-[var(--hover-bg)] disabled:opacity-50"
            >
              ↑
            </button>
            <button
              type="button"
              onClick={() => {
                moveActive(1);
                inputRef.current?.focus();
              }}
              disabled={results.length === 0}
              aria-label="Next result"
              className="rounded border border-[var(--input-border)] px-1.5 py-0.5 hover:bg-[var(--hover-bg)] disabled:opacity-50"
            >
              ↓
            </button>
            navigate
          </span>
          <span className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                confirmActive();
                inputRef.current?.focus();
              }}
              disabled={results.length === 0}
              aria-label="Open highlighted result"
              className="rounded border border-[var(--input-border)] px-1.5 py-0.5 hover:bg-[var(--hover-bg)] disabled:opacity-50"
            >
              ↵
            </button>
            open
          </span>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}