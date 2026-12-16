/**
 * UI presentation for Financial Health — maps existing engine metrics to
 * Stable / Tight / At Risk / Critical. No invented numeric score.
 */

export type HealthStatus = "STABLE" | "TIGHT" | "AT_RISK" | "CRITICAL";

export type HealthPresentationInput = {
  emergencyCoverageMonths: number | null;
  debtRatio: number | null;
  netCashFlow: number;
  shortfallCount: number;
  liquidAssets: number;
};

export type HealthPresentation = {
  status: HealthStatus;
  /** 0–1 for gauge fill only — not a published health score. */
  gaugeFill: number;
};

/**
 * Deterministic status from metrics already computed by the financial engine.
 * Order: CRITICAL → AT_RISK → TIGHT → STABLE.
 */
export function deriveHealthPresentation(
  input: HealthPresentationInput
): HealthPresentation {
  const coverage = input.emergencyCoverageMonths;
  const debtRatio = input.debtRatio;
  const { netCashFlow, shortfallCount, liquidAssets } = input;

  let status: HealthStatus = "STABLE";

  // debtRatio from engine is 0–100 (PERCENT), same as savingsRate.
  if (
    shortfallCount > 0 ||
    liquidAssets < 0 ||
    (coverage != null && coverage < 1) ||
    (debtRatio != null && debtRatio >= 50)
  ) {
    status = "CRITICAL";
  } else if (
    (coverage != null && coverage < 3) ||
    (debtRatio != null && debtRatio >= 35) ||
    netCashFlow < 0
  ) {
    status = "AT_RISK";
  } else if (
    (coverage != null && coverage < 6) ||
    (debtRatio != null && debtRatio >= 25)
  ) {
    status = "TIGHT";
  }

  const gaugeFill = (() => {
    switch (status) {
      case "STABLE":
        return 0.82;
      case "TIGHT":
        return 0.62;
      case "AT_RISK":
        return 0.38;
      case "CRITICAL":
        return 0.18;
    }
  })();

  return { status, gaugeFill };
}
