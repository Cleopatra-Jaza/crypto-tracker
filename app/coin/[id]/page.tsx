import type { Metadata } from "next";
import { Suspense } from "react";
import CoinDetail from "./CoinDetail";
import { SITE } from "@/lib/site";
import { cgFetch } from "@/lib/coingecko";

type CoinMeta = {
  name?: string;
  symbol?: string;
  description?: { en?: string };
  image?: { large?: string };
  market_data?: {
    current_price?: { usd?: number };
    price_change_percentage_24h?: number;
  };
};

function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value >= 1 ? 2 : 6,
  }).format(value);
}

function plainText(input: string): string {
  return input.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function truncate(input: string, max: number): string {
  if (input.length <= max) return input;
  const slice = input.slice(0, max);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 40 ? slice.slice(0, lastSpace) : slice).trim()}…`;
}

async function getCoinMeta(id: string): Promise<CoinMeta | null> {
  try {
    const res = await cgFetch(
      `/coins/${encodeURIComponent(id)}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`,
      600
    );
    if (!res.ok) return null;
    return (await res.json()) as CoinMeta;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const coin = await getCoinMeta(id);
  const name = coin?.name || id;
  const symbol = coin?.symbol?.toUpperCase();
  const price = coin?.market_data?.current_price?.usd;
  const change = coin?.market_data?.price_change_percentage_24h;
  const coinDescription = plainText(coin?.description?.en ?? "");

  const title = symbol ? `${name} (${symbol}) Price & Chart` : `${name} Price & Chart`;
  const detailParts = [
    typeof price === "number" ? `Live ${name} price ${formatUsd(price)}` : `Live ${name} price`,
    typeof change === "number" ? `${change >= 0 ? "+" : ""}${change.toFixed(2)}% 24h` : null,
  ].filter(Boolean);
  const baseDescription = `${detailParts.join(" · ")}. Track ${name}${symbol ? ` (${symbol})` : ""} charts, market stats, DCA calculator, and AI sentiment analysis on ${SITE.name}.`;
  const description = coinDescription
    ? truncate(`${baseDescription} ${coinDescription}`, 220)
    : baseDescription;

  const image = coin?.image?.large || "/opengraph-image";
  const url = `/coin/${encodeURIComponent(id)}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      siteName: SITE.name,
      title: `${title} | ${SITE.name}`,
      description,
      images: [{ url: image, alt: `${name} (${symbol ?? id}) price chart and market stats` }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${SITE.name}`,
      description,
      images: [image],
    },
  };
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CoinDetail id={id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-6">Loading...</p>}>
      <Content params={params} />
    </Suspense>
  );
}
