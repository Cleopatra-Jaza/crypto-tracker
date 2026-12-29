import type { Metadata } from "next";
import type { Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import AuthButton from "@/components/AuthButton";
import CommandSearch from "@/components/CommandSearch";
import CurrencySelect from "@/components/CurrencySelect";
import ThemeToggle from "@/components/ThemeToggle";
import AlertChecker from "@/components/AlertChecker";
import BottomNav from "@/components/BottomNav";
import Logo from "@/components/Logo";
import PushServiceWorkerRegistrar from "@/components/PushServiceWorkerRegistrar";
import ScrollProgress from "@/components/ScrollProgress";
import { ToastProvider } from "@/components/Toast";
import { SITE } from "@/lib/site";
import { DemoModeProvider } from "@/lib/demoMode";
import DemoBanner from "@/components/DemoBanner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  applicationName: SITE.name,
  title: {
    default: `${SITE.name} | Live Prices, Charts & Portfolio`,
    template: `%s | ${SITE.name}`,
  },
  description:
    "Track live cryptocurrency prices, interactive charts, market news, portfolio performance, alerts, and AI sentiment insights in one fast dashboard.",
  keywords: [
    "crypto tracker",
    "cryptocurrency prices",
    "bitcoin price",
    "ethereum price",
    "crypto portfolio",
    "crypto charts",
    "market sentiment",
    "price alerts",
    "crypto news",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE.url,
    siteName: SITE.name,
    title: `${SITE.name} | Live Prices, Charts & Portfolio`,
    description:
      "Track live cryptocurrency prices, interactive charts, market news, portfolio performance, alerts, and AI sentiment insights.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Crypto Tracker dashboard preview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} | Live Prices, Charts & Portfolio`,
    description:
      "Live crypto prices, charts, portfolio tracking, alerts, and AI sentiment insights.",
    images: ["/opengraph-image"],
  },
  appleWebApp: {
    capable: true,
    title: SITE.name,
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/192", sizes: "192x192", type: "image/png" },
      { url: "/icons/512", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/192", sizes: "192x192", type: "image/png" }],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('theme');var d=t==='dark'||(t===null&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();",
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
      <ToastProvider>
      <DemoModeProvider>
      <div className="sticky top-0 z-40">
      <DemoBanner />
      <header
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--card-border)] px-4 py-3 backdrop-blur-md md:flex-nowrap md:items-center md:justify-between md:py-2"
        style={{ backgroundColor: "color-mix(in srgb, var(--background) 82%, transparent)" }}
      >
        <div className="flex min-w-0 items-center gap-2 md:gap-4">
          <Link href="/" className="flex min-w-0 items-center gap-2 truncate text-base font-medium md:font-normal">
            <Logo size={28} aria-hidden />
            <span className="truncate">Crypto Tracker</span>
          </Link>
          <nav className="hidden md:flex items-center gap-4">
            <Link href="/portfolio">Portfolio</Link>
            <Link href="/compare">Compare</Link>
            <Link href="/alerts">Alerts</Link>
            <Link href="/news">News</Link>
          </nav>
        </div>
        <div className="flex items-center gap-2 min-w-0 [&_button]:min-h-10 [&_select]:min-h-10 md:[&_button]:min-h-0 md:[&_select]:min-h-0 [&_select]:text-sm">
          <CommandSearch />
          <Suspense fallback={null}>
            <AuthButton />
          </Suspense>
          <ThemeToggle />
          <CurrencySelect />
        </div>
      </header>
      </div>
      <div className="pb-24 md:pb-0">
        {children}
      </div>
      <footer className="mt-auto px-4 py-6 pb-24 text-center text-xs text-[var(--muted)] md:pb-6">
        <p>
          {SITE.name} · Data: CoinGecko, Binance, alternative.me · Not financial advice
        </p>
        <div className="mt-2 flex items-center justify-center gap-1">
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--foreground)]"
          >
            Privacy
          </Link>
          <Link
            href="/terms"
            className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--foreground)]"
          >
            Terms
          </Link>
        </div>
      </footer>
      <BottomNav />
      <AlertChecker />
      <PushServiceWorkerRegistrar />
      <Analytics />
      <SpeedInsights />
      </DemoModeProvider>
      </ToastProvider>
    </body>
    </html>
  );
}
