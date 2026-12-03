"use client";

import { useCallback, useSyncExternalStore } from "react";

// True when the viewport is below `breakpoint` (default 640px = Tailwind `sm`).
export function useIsMobile(breakpoint = 640): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    [breakpoint]
  );
  const getSnapshot = useCallback(
    () => window.matchMedia(`(max-width: ${breakpoint - 1}px)`).matches,
    [breakpoint]
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}