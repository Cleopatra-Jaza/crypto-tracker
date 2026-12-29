"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { parsePortfolioCsv, type CoinLike, type ImportRow } from "@/lib/csvImport";
import { useToast } from "@/components/Toast";
import { useIsMobile } from "@/lib/useIsMobile";

type Props = {
  open: boolean;
  onClose: () => void;
  coins: CoinLike[];
  onImported?: () => void | Promise<void>;
  onImportRows?: (rows: { coinId: string; amount: number; buyPrice: number; date: string | null }[]) => number | Promise<number>;
};

export default function ImportCsvModal({ open, onClose, coins, onImported, onImportRows }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();
  const isMobile = useIsMobile();
  const toast = useToast();
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [done, setDone] = useState<number | null>(null);

  function reset() {
    setFileName("");
    setRows([]);
    setFatalError(null);
    setImportError("");
    setDone(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function close() {
    reset();
    onClose();
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setImportError("");
    setDone(null);
    try {
      const text = await file.text();
      const result = parsePortfolioCsv(text, coins);
      setRows(result.rows);
      setFatalError(result.fatalError);
    } catch (err) {
      setRows([]);
      setFatalError(err instanceof Error ? err.message : "Failed to read file");
    }
  }

  const validRows = rows.filter((r) => r.errors.length === 0);
  const invalidCount = rows.length - validRows.length;

  async function handleImport() {
    if (validRows.length === 0) return;
    setImporting(true);
    setImportError("");
    try {
      const payload = validRows.map((r) => ({
        coinId: r.coinId as string,
        amount: r.amount as number,
        buyPrice: r.buyPrice as number,
        date: r.date ?? null,
      }));
      if (onImportRows) {
        const imported = await onImportRows(payload);
        setDone(typeof imported === "number" ? imported : validRows.length);
        toast.push(
          `Imported ${typeof imported === "number" ? imported : validRows.length} holding${
            (typeof imported === "number" ? imported : validRows.length) === 1 ? "" : "s"
          }`
        );
      } else {
        const res = await fetch("/api/portfolio/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rows: payload.map((r) => ({
              coinId: r.coinId,
              amount: r.amount,
              buyPrice: r.buyPrice,
              date: r.date ?? undefined,
            })),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Import failed");
        setDone(typeof data.imported === "number" ? data.imported : validRows.length);
        toast.push(
          `Imported ${typeof data.imported === "number" ? data.imported : validRows.length} holding${
            (typeof data.imported === "number" ? data.imported : validRows.length) === 1 ? "" : "s"
          }`
        );
      }
      if (onImported) await onImported();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-end justify-center sm:items-start sm:overflow-y-auto sm:px-4 sm:py-8"
          role="dialog"
          aria-modal="true"
          aria-label="Import portfolio CSV"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <motion.div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onMouseDown={close}
          />
          <motion.div
            className={
              isMobile
                ? "relative w-full max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl"
                : "relative w-full max-w-3xl overflow-hidden rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl"
            }
            initial={isMobile ? { y: "100%" } : reduce ? false : { opacity: 0, scale: 0.96, y: 8 }}
            animate={isMobile ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={isMobile ? { y: "100%" } : reduce ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            drag={isMobile ? "y" : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) close();
            }}
          >
            {isMobile && (
              <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-[var(--muted)]/40" />
            )}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--card-border)] px-4 py-3">
          <h2 className="text-base font-semibold">Import CSV</h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="rounded-lg border border-[var(--input-border)] px-2 py-1 text-sm"
          >
            ✕
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-4">
          <p className="mb-3 text-sm text-[var(--muted)]">
            Accepts our exported portfolio CSV or standard columns (symbol, quantity,
            buy_price, date). Rows are matched to coins by symbol or name.
          </p>

          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={onFile}
            className="mb-3 block w-full text-sm"
          />

          {fatalError && (
            <p className="mb-3 text-sm text-red-700 dark:text-red-500">
              Could not parse CSV: {fatalError}
            </p>
          )}

          {done != null ? (
            <div className="rounded-lg border border-green-500/40 bg-green-500/10 p-4 text-sm text-green-700 dark:text-green-400">
              Imported {done} holding{done === 1 ? "" : "s"}.
            </div>
          ) : (
            <>
              {rows.length > 0 && (
                <>
                  <p className="mb-2 text-sm">
                    {validRows.length} valid row{validRows.length === 1 ? "" : "s"}
                    {invalidCount > 0 && (
                      <span className="text-red-700 dark:text-red-500">
                        {" "}· {invalidCount} with errors
                      </span>
                    )}
                    {fileName && (
                      <span className="text-[var(--muted)]"> · {fileName}</span>
                    )}
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-[var(--card-border)]">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[var(--card-border)] text-[var(--muted)]">
                          <th className="p-2">#</th>
                          <th className="p-2">Coin</th>
                          <th className="p-2 text-right">Amount</th>
                          <th className="p-2 text-right">Buy price</th>
                          <th className="p-2">Date</th>
                          <th className="p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => {
                          const ok = r.errors.length === 0;
                          return (
                            <tr
                              key={r.rowNumber}
                              className={`border-b border-[var(--card-border)] ${
                                ok ? "" : "bg-red-500/10"
                              }`}
                            >
                              <td className="p-2 text-[var(--muted)]">{r.rowNumber}</td>
                              <td className="p-2">
                                <div className="font-medium">
                                  {r.name || r.symbol || r.coinId || "—"}
                                </div>
                                {(r.name || r.symbol) && (
                                  <div className="text-xs uppercase text-[var(--muted)]">
                                    {r.symbol}
                                  </div>
                                )}
                              </td>
                              <td className="p-2 text-right tabular-nums">
                                {r.amount ?? "—"}
                              </td>
                              <td className="p-2 text-right tabular-nums">
                                {r.buyPrice ?? "—"}
                              </td>
                              <td className="p-2 text-[var(--muted)]">{r.date ?? "—"}</td>
                              <td className="p-2">
                                {ok ? (
                                  <span className="text-green-700 dark:text-green-500">OK</span>
                                ) : (
                                  <span className="text-red-700 dark:text-red-500">
                                    {r.errors.join("; ")}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {importError && (
                <p className="mt-3 text-sm text-red-700 dark:text-red-500">{importError}</p>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--card-border)] px-4 py-3">
          <button
            type="button"
            onClick={close}
            className="rounded-lg border border-[var(--input-border)] px-4 py-2 text-sm"
          >
            {done != null ? "Close" : "Cancel"}
          </button>
          {done == null && (
            <button
              type="button"
              onClick={handleImport}
              disabled={validRows.length === 0 || importing}
              className="rounded-lg border border-green-500 bg-green-500 px-4 py-2 text-sm text-black transition hover:shadow-lg hover:shadow-green-500/20 disabled:opacity-50"
            >
              {importing
                ? "Importing…"
                : `Import ${validRows.length} row${validRows.length === 1 ? "" : "s"}`}
            </button>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}