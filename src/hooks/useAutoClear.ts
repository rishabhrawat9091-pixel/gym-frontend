"use client";

import { useEffect } from "react";

/**
 * Automatically clears a popup/banner message after `delayMs` (default 5000ms).
 */
export function useAutoClear<T>(
  value: T | null,
  clear: (next: null) => void,
  delayMs = 5000
): void {
  useEffect(() => {
    if (!value) return;
    const timer = window.setTimeout(() => {
      clear(null);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, clear, delayMs]);
}
