type HapticPattern = "success" | "error" | "vibrate" | "heavy" | "light";

const PATTERNS: Record<HapticPattern, number | number[]> = {
  success: [10, 50, 10],      // 2 vibrações curtas
  error: [30, 50, 30, 50, 30], // 3 vibrações longas
  vibrate: 10,                 // 1 vibração curta
  heavy: [20, 40, 20, 40, 20], // 3 vibrações médias
  light: 5,                    // 1 vibração muito curta
};

/** One optional device actuator for hook and non-hook consumers. Feedback must
 * never turn a successful durable operation into a displayed failure. */
export function triggerHaptic(pattern: HapticPattern = "vibrate"): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  try {
    if (typeof navigator.vibrate !== "function") return;
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // Unsupported/restricted feedback is not a failed application operation.
  }
}

// Stable public identity: callbacks depending on trigger need not be rebuilt on
// every render. Do not throttle independent meaningful events globally.
const HAPTIC_FEEDBACK = Object.freeze({ trigger: triggerHaptic });

export function useHapticFeedback() {
  return HAPTIC_FEEDBACK;
}
