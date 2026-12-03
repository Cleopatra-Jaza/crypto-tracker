"use client";

import { motion, useReducedMotion } from "framer-motion";

const R = 80;
const ARC = Math.PI * R; // semi-circle length
const PATH = "M 20 100 A 80 80 0 0 1 180 100";

export default function FearGreedGauge({
  value,
  color,
}: {
  value: number;
  color: string;
}) {
  const reduce = useReducedMotion();
  const pct = Math.min(100, Math.max(0, value)) / 100;
  const offset = ARC * (1 - pct);
  const rotate = -90 + pct * 180;

  return (
    <svg
      viewBox="0 0 200 112"
      className="w-full max-w-[220px]"
      role="img"
      aria-label={`Fear and Greed index ${value} out of 100`}
    >
      <defs>
        <linearGradient id="fgGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="50%" stopColor="#9ca3af" />
          <stop offset="100%" stopColor="#22c55e" />
        </linearGradient>
      </defs>
      <path
        d={PATH}
        fill="none"
        stroke="var(--skeleton)"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <motion.path
        d={PATH}
        fill="none"
        stroke="url(#fgGrad)"
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={ARC}
        initial={reduce ? false : { strokeDashoffset: ARC }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.g
        style={{ transformOrigin: "100px 100px" }}
        initial={reduce ? false : { rotate: -90 }}
        animate={{ rotate }}
        transition={{ type: "spring", stiffness: 60, damping: 14 }}
      >
        <line
          x1="100"
          y1="100"
          x2="100"
          y2="32"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
        />
      </motion.g>
      <circle cx="100" cy="100" r="6" fill={color} />
    </svg>
  );
}