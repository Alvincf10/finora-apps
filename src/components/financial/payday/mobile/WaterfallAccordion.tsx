"use client";

/**
 * Mobile accordion defaults for Payday waterfall.
 * Desktop keeps more groups expanded for scanning.
 */
export function defaultWaterfallOpenState(isMobile: boolean) {
  if (isMobile) {
    return {
      debts: true,
      fixed: false,
      goals: false,
      buffer: false,
      fun: false,
      other: false,
    };
  }
  return {
    debts: true,
    fixed: true,
    buffer: true,
    fun: true,
    goals: true,
    other: false,
  };
}
