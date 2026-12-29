import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Crypto Tracker",
    short_name: "CryptoTracker",
    description: "Live crypto prices, charts, watchlist and portfolio tracker",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [
      {
        src: "/icons/192?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/512?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/192?maskable=1&v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/512?maskable=1&v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Market",
        short_name: "Market",
        description: "View live crypto market prices",
        url: "/",
        icons: [{ src: "/icons/192?v=2", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Portfolio",
        short_name: "Portfolio",
        description: "Track your crypto portfolio",
        url: "/portfolio",
        icons: [{ src: "/icons/192?v=2", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Alerts",
        short_name: "Alerts",
        description: "Manage price alerts",
        url: "/alerts",
        icons: [{ src: "/icons/192?v=2", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
