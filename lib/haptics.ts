// Safe, non-blocking haptic feedback. No-ops on unsupported browsers.
export function triggerHaptic(duration = 8): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(duration);
    }
  } catch {
    // ignore
  }
}