import Papa from "papaparse";

export type CoinLike = { id: string; name: string; symbol: string };

export type ImportRow = {
  rowNumber: number;
  coinId: string | null;
  name: string;
  symbol: string;
  amount: number | null;
  buyPrice: number | null;
  date: string | null;
  errors: string[];
};

export type ParseResult = {
  rows: ImportRow[];
  fatalError: string | null;
};

const HEADER_ALIASES = {
  name: ["coin", "name", "coinname"],
  symbol: ["symbol", "ticker", "coinsymbol"],
  amount: ["amount", "quantity", "qty", "coins", "holdings"],
  buyPrice: [
    "buyprice",
    "buypriceusd",
    "price",
    "buy",
    "cost",
    "costbasis",
    "avgprice",
    "purchaseprice",
  ],
  date: ["date", "buydate", "purchasedate", "time", "timestamp"],
} as const;

export function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pick(obj: Record<string, unknown>, aliases: readonly string[]): unknown {
  for (const alias of aliases) {
    if (alias in obj) return obj[alias];
  }
  return undefined;
}

function parseNumeric(raw: unknown): { value: number | null; error: string | null } {
  const s = String(raw ?? "").trim();
  if (s === "") return { value: null, error: "missing" };
  const cleaned = s.replace(/^'/, "").replace(/[$,\s]/g, "");
  if (cleaned === "") return { value: null, error: "not a number" };
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return { value: null, error: "not a number" };
  return { value: n, error: null };
}

function parseDate(raw: unknown): { value: string | null; error: string | null } {
  const s = String(raw ?? "").trim();
  if (s === "") return { value: null, error: null };
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return { value: null, error: "invalid date" };
  return { value: d.toISOString().slice(0, 10), error: null };
}

export function parsePortfolioCsv(text: string, coins: CoinLike[]): ParseResult {
  const bySymbol = new Map<string, string>();
  const byName = new Map<string, string>();
  const byId = new Map<string, string>();
  for (const c of coins) {
    if (c.symbol) bySymbol.set(c.symbol.toLowerCase(), c.id);
    if (c.name) byName.set(c.name.toLowerCase(), c.id);
    if (c.id) byId.set(c.id.toLowerCase(), c.id);
  }

  const parsed = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => normalizeHeader(h),
  });

  const fatalError =
    parsed.errors.find((e) => e.type === "Quotes" || e.code === "MissingQuotes")
      ?.message ?? null;

  const rows: ImportRow[] = [];
  const dataRows = parsed.data ?? [];

  dataRows.forEach((raw, i) => {
    const rowNumber = i + 1;
    const name = String(pick(raw, HEADER_ALIASES.name) ?? "").trim();
    const symbol = String(pick(raw, HEADER_ALIASES.symbol) ?? "").trim();
    const amountRaw = pick(raw, HEADER_ALIASES.amount);
    const buyPriceRaw = pick(raw, HEADER_ALIASES.buyPrice);
    const dateRaw = pick(raw, HEADER_ALIASES.date);

    // Skip our own export's trailing "Total" summary row and fully blank rows.
    const isTotal = name.toLowerCase() === "total" && symbol === "";
    const isBlank =
      name === "" && symbol === "" && amountRaw == null && buyPriceRaw == null;
    if (isTotal || isBlank) return;

    const errors: string[] = [];

    const candidate = symbol || name;
    let coinId: string | null = null;
    if (candidate) {
      coinId =
        bySymbol.get(candidate.toLowerCase()) ??
        byName.get(candidate.toLowerCase()) ??
        byId.get(candidate.toLowerCase()) ??
        null;
      if (!coinId) errors.push(`Unknown coin "${candidate}"`);
    } else {
      errors.push("Missing coin symbol or name");
    }

    const amount = parseNumeric(amountRaw);
    if (amount.error === "missing") errors.push("Amount is required");
    else if (amount.error) errors.push("Amount is not a number");
    else if (amount.value != null && amount.value <= 0)
      errors.push("Amount must be greater than 0");

    const buyPrice = parseNumeric(buyPriceRaw);
    if (buyPrice.error === "missing") errors.push("Buy price is required");
    else if (buyPrice.error) errors.push("Buy price is not a number");
    else if (buyPrice.value != null && buyPrice.value < 0)
      errors.push("Buy price must be 0 or greater");

    const date = parseDate(dateRaw);
    if (date.error) errors.push("Invalid date");

    rows.push({
      rowNumber,
      coinId,
      name,
      symbol,
      amount: amount.value,
      buyPrice: buyPrice.value,
      date: date.value,
      errors,
    });
  });

  return { rows, fatalError };
}