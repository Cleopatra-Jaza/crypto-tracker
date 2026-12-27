export type Sentiment = "Bullish" | "Bearish" | "Neutral";

export type SentimentResult = {
  sentiment: Sentiment;
  score: number;
  summary: string;
  drivers: string[];
  updatedAt: string;
};

export type SentimentFields = Omit<SentimentResult, "updatedAt">;

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function clampScore(value: unknown): number {
  const n = asNumber(value);
  if (n === null) return 50;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function normalizeSentiment(value: unknown, score: number): Sentiment {
  if (value === "Bullish" || value === "Bearish" || value === "Neutral") {
    return value;
  }
  if (score >= 60) return "Bullish";
  if (score <= 40) return "Bearish";
  return "Neutral";
}

export function normalizeDrivers(value: unknown): string[] {
  const items = Array.isArray(value) ? value : [];
  const drivers = items
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .slice(0, 3);
  while (drivers.length < 3) {
    drivers.push("Insufficient signal from available data.");
  }
  return drivers;
}

export function normalizeSummary(value: unknown, sentiment: Sentiment): string {
  if (typeof value === "string") {
    const trimmed = value.trim().replace(/\s+/g, " ");
    if (trimmed.length > 0) return trimmed.slice(0, 400);
  }
  return `${sentiment} sentiment based on limited recent data. Market signals are mixed and should be monitored.`;
}

export function parseModelJson(text: string): unknown | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as unknown;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function extractText(response: unknown): string {
  if (!response || typeof response !== "object") return "";
  const r = response as { text?: unknown; candidates?: unknown };
  if (typeof r.text === "string") return r.text;
  if (Array.isArray(r.candidates) && r.candidates.length > 0) {
    const c = r.candidates[0] as { content?: { parts?: Array<{ text?: unknown }> } };
    const parts = c?.content?.parts;
    if (Array.isArray(parts)) {
      return parts
        .map((p) => (typeof p?.text === "string" ? p.text : ""))
        .join("")
        .trim();
    }
  }
  return "";
}

export function normalizeSentimentResult(parsed: unknown): SentimentFields | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const r = parsed as Record<string, unknown>;
  const score = clampScore(r.score);
  const sentiment = normalizeSentiment(r.sentiment, score);
  const summary = normalizeSummary(r.summary, sentiment);
  const drivers = normalizeDrivers(r.drivers);
  return { sentiment, score, summary, drivers };
}
