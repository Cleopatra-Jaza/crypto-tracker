import { ImageResponse } from "next/og";
import { SITE } from "@/lib/site";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";
export const alt = "Crypto Tracker - live crypto prices, charts, and portfolio insights";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background:
            "linear-gradient(135deg, #0a0a0a 0%, #111827 45%, #052e1a 100%)",
          color: "#ededed",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: 16,
              background: "#22c55e",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#052e16",
              fontSize: 32,
              fontWeight: 700,
            }}
          >
            CT
          </div>
          <div style={{ display: "flex", fontSize: 36, fontWeight: 700 }}>
            {SITE.name}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              fontSize: 64,
              fontWeight: 700,
              lineHeight: 1.1,
              maxWidth: 980,
            }}
          >
            Live crypto prices, charts & portfolio insights
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 28,
              color: "#9ca3af",
              maxWidth: 920,
              lineHeight: 1.35,
            }}
          >
            Track markets, compare coins, set alerts, and get AI sentiment analysis.
          </div>
        </div>

        <div style={{ display: "flex", gap: 16 }}>
          {["Live Prices", "Portfolio", "Alerts", "AI Sentiment"].map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                padding: "12px 20px",
                borderRadius: 999,
                border: "1px solid #374151",
                background: "rgba(31,41,55,0.72)",
                color: "#d1d5db",
                fontSize: 22,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    size
  );
}
