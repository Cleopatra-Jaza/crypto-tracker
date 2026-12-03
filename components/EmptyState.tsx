import type { ReactNode } from "react";

export function PortfolioIcon({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden>
      <rect x="6" y="10" width="36" height="28" rx="4" />
      <path d="M6 18h36" />
      <path d="M16 28h6M16 33h10" />
    </svg>
  );
}

export function WatchlistIcon({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden>
      <path d="M24 6l5.2 10.6 11.7 1.7-8.5 8.3 2 11.6L24 32.9 13.6 38.2l2-11.6L7.1 18.3l11.7-1.7L24 6Z" />
    </svg>
  );
}

export function AlertsIcon({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden>
      <path d="M24 8a10 10 0 0 0-10 10v6l-3 5h26l-3-5v-6a10 10 0 0 0-10-10Z" />
      <path d="M20 34a4 4 0 0 0 8 0" />
    </svg>
  );
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-10 text-center">
      <div className="mb-3 text-[var(--muted)]">{icon}</div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}