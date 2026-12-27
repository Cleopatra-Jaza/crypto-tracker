import { describe, it, expect } from "vitest";
import {
  clampScore,
  normalizeSentiment,
  normalizeDrivers,
  normalizeSummary,
  parseModelJson,
  extractText,
  normalizeSentimentResult,
} from "./sentiment";

describe("clampScore", () => {
  it("clamps and rounds numeric values into 0-100", () => {
    expect(clampScore(72.6)).toBe(73);
    expect(clampScore(0)).toBe(0);
    expect(clampScore(100)).toBe(100);
    expect(clampScore(-10)).toBe(0);
    expect(clampScore(150)).toBe(100);
  });

  it("accepts numeric strings and falls back to 50 for invalid values", () => {
    expect(clampScore("42")).toBe(42);
    expect(clampScore("oops")).toBe(50);
    expect(clampScore(null)).toBe(50);
    expect(clampScore(undefined)).toBe(50);
  });
});

describe("normalizeSentiment", () => {
  it("passes through valid sentiments", () => {
    expect(normalizeSentiment("Bullish", 10)).toBe("Bullish");
    expect(normalizeSentiment("Bearish", 90)).toBe("Bearish");
    expect(normalizeSentiment("Neutral", 90)).toBe("Neutral");
  });

  it("derives sentiment from score when value is invalid", () => {
    expect(normalizeSentiment("UP", 80)).toBe("Bullish");
    expect(normalizeSentiment("DOWN", 20)).toBe("Bearish");
    expect(normalizeSentiment("???", 50)).toBe("Neutral");
  });
});

describe("normalizeDrivers", () => {
  it("keeps up to 3 trimmed string drivers", () => {
    expect(normalizeDrivers(["  Strong inflows  ", "ETF demand", "Positive momentum", "extra"]))
      .toEqual(["Strong inflows", "ETF demand", "Positive momentum"]);
  });

  it("filters non-strings and pads to 3 items", () => {
    const out = normalizeDrivers(["Volume spike", 1, null]);
    expect(out).toHaveLength(3);
    expect(out[0]).toBe("Volume spike");
    expect(out[1]).toContain("Insufficient signal");
    expect(out[2]).toContain("Insufficient signal");
  });
});

describe("normalizeSummary", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeSummary("  Line one.   Line two.  ", "Neutral")).toBe("Line one. Line two.");
  });

  it("falls back when summary is missing or empty", () => {
    expect(normalizeSummary("", "Bullish")).toContain("Bullish");
    expect(normalizeSummary(null, "Bearish")).toContain("Bearish");
  });
});

describe("parseModelJson", () => {
  it("parses plain JSON", () => {
    expect(parseModelJson('{"sentiment":"Bullish","score":70}')).toEqual({
      sentiment: "Bullish",
      score: 70,
    });
  });

  it("extracts a JSON object from wrapped text", () => {
    const text = 'Here is the result:\n```json\n{"sentiment":"Neutral","score":50}\n```';
    expect(parseModelJson(text)).toEqual({ sentiment: "Neutral", score: 50 });
  });

  it("returns null for invalid JSON", () => {
    expect(parseModelJson("not json")).toBeNull();
    expect(parseModelJson("")).toBeNull();
  });
});

describe("extractText", () => {
  it("reads response.text when present", () => {
    expect(extractText({ text: '{"a":1}' })).toBe('{"a":1}');
  });

  it("reads candidate parts when text is missing", () => {
    expect(
      extractText({
        candidates: [{ content: { parts: [{ text: "{" }, { text: '"ok":true}' }] } }],
      })
    ).toBe('{"ok":true}');
  });

  it("returns empty string for unknown shapes", () => {
    expect(extractText(null)).toBe("");
    expect(extractText({})).toBe("");
  });
});

describe("normalizeSentimentResult", () => {
  it("normalizes a complete model payload", () => {
    const out = normalizeSentimentResult({
      sentiment: "Bullish",
      score: 77.2,
      summary: "  Momentum is positive.  Buyers are active. ",
      drivers: ["Rising volume", "Positive news", "Higher highs"],
    });
    expect(out).toEqual({
      sentiment: "Bullish",
      score: 77,
      summary: "Momentum is positive. Buyers are active.",
      drivers: ["Rising volume", "Positive news", "Higher highs"],
    });
  });

  it("fills defaults for malformed payloads", () => {
    const out = normalizeSentimentResult({ score: 12, drivers: "nope" });
    expect(out).not.toBeNull();
    expect(out?.sentiment).toBe("Bearish");
    expect(out?.score).toBe(12);
    expect(out?.drivers).toHaveLength(3);
    expect(typeof out?.summary).toBe("string");
  });

  it("returns null for non-object payloads", () => {
    expect(normalizeSentimentResult(null)).toBeNull();
    expect(normalizeSentimentResult([])).toBeNull();
    expect(normalizeSentimentResult("x")).toBeNull();
  });
});
