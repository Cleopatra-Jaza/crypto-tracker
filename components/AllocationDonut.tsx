"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

export type DonutSegment = {
  name: string;
  percent: number;
  color: string;
  offset: number;
};

export default function AllocationDonut({
  segments,
  totalLabel,
}: {
  segments: DonutSegment[];
  totalLabel: string;
}) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const shown = active != null ? segments[active] : null;

  return (
    <div className="relative" style={{ width: 180, height: 180 }}>
      <svg
        viewBox="0 0 42 42"
        width="180"
        height="180"
        role="img"
        aria-label="Portfolio allocation"
        className="block -rotate-90"
      >
        <circle
          cx="21"
          cy="21"
          r="15.9155"
          fill="transparent"
          stroke="var(--skeleton)"
          strokeWidth="6"
        />
        {segments.map((s, i) => (
          <motion.circle
            key={`${s.name}-${i}`}
            cx="21"
            cy="21"
            r="15.9155"
            fill="transparent"
            stroke={s.color}
            style={{ transformOrigin: "21px 21px", cursor: "pointer" }}
            initial={reduce ? false : { strokeDasharray: "0 100" }}
            animate={{
              strokeDasharray: `${s.percent} ${100 - s.percent}`,
              strokeDashoffset: -s.offset,
              strokeWidth: active === i ? 7.5 : 6,
            }}
            transition={{
              duration: reduce ? 0 : 0.9,
              ease: [0.22, 1, 0.36, 1],
              delay: reduce ? 0 : i * 0.08,
            }}
            whileHover={reduce ? undefined : { scale: 1.06 }}
            whileTap={reduce ? undefined : { scale: 1.06 }}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onTouchStart={() => setActive(i)}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        {shown ? (
          <>
            <span className="text-sm font-semibold">{shown.percent.toFixed(2)}%</span>
            <span className="max-w-[110px] truncate text-xs text-[var(--muted)]">
              {shown.name}
            </span>
          </>
        ) : (
          <span className="text-sm font-semibold">{totalLabel}</span>
        )}
      </div>
    </div>
  );
}