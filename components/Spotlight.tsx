"use client";

import { useEffect, useRef } from "react";
import {
  motion,
  useMotionValue,
  useMotionTemplate,
  useReducedMotion,
} from "framer-motion";

// Drop inside a `relative overflow-hidden` card to add a cursor-tracking
// radial spotlight. Listens on the parent element so it stays 60fps (motion
// values only, no React re-renders).
export default function Spotlight() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(50);
  const my = useMotionValue(50);
  const background = useMotionTemplate`radial-gradient(220px circle at ${mx}% ${my}%, rgba(34,197,94,0.12), transparent 60%)`;

  useEffect(() => {
    if (reduce) return;
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const move = (e: MouseEvent) => {
      const r = parent.getBoundingClientRect();
      mx.set(((e.clientX - r.left) / r.width) * 100);
      my.set(((e.clientY - r.top) / r.height) * 100);
    };
    const leave = () => {
      mx.set(50);
      my.set(50);
    };
    parent.addEventListener("mousemove", move);
    parent.addEventListener("mouseleave", leave);
    return () => {
      parent.removeEventListener("mousemove", move);
      parent.removeEventListener("mouseleave", leave);
    };
  }, [mx, my, reduce]);

  if (reduce) return null;
  return (
    <motion.div
      ref={ref}
      className="pointer-events-none absolute inset-0 z-0 rounded-[inherit]"
      style={{ background }}
      aria-hidden
    />
  );
}