import { calculateEmergencyCoverageMonths } from "@/lib/financial/shared/emergency-coverage";

export const PURCHASE_CHECK_RULES_VERSION = "purchase-check-1";
export const PURCHASE_BUFFER_MONTHS = 3;

export type PurchaseWhenMonths = 0 | 1 | 3;

export type PurchaseVerdict =
  | "SAFE"
  | "TIGHT"
  | "RISKY"
  | "INSUFFICIENT_DATA";

export type PurchaseReasonCode =
  | "HISTORY_USED"
  | "HISTORY_FALLBACK_CURRENT"
  | "HISTORY_THIN"
  | "CASH_AFTER_NEGATIVE"
  | "CASH_AFTER_BELOW_BUFFER"
  | "BUFFER_KEPT"
  | "SPARE_NEGATIVE"
  | "WAIT_HELPS"
  | "WAIT_DOES_NOT_HELP"
  | "ESSENTIALS_UNKNOWN"
  | "READ_ONLY";

export type PurchaseCheckSnapshot = {
  currency: string;
  historyMonthsUsed: number;
  usedCurrentPeriodFallback: boolean;
  avgIncome: number;
  avgExpense: number;
  monthlySpare: number;
  liquidAssets: number;
  essentialMonthly: number | null;
  emergencyFund: number;
};

export type PurchaseCheckInput = {
  itemName: string;
  amount: number;
  whenMonths: PurchaseWhenMonths;
};

export type PurchaseCheckResult = {
  rulesVersion: string;
  itemName: string;
  amount: number;
  whenMonths: PurchaseWhenMonths;
  verdict: PurchaseVerdict;
  monthlySpare: number;
  liquidNow: number;
  projectedLiquid: number;
  cashAfter: number;
  bufferAmount: number;
  bufferMonths: number;
  coverageMonthsAfter: number | null;
  suggestedWaitMonths: number | null;
  reasons: PurchaseReasonCode[];
  assumptions: string[];
  snapshot: PurchaseCheckSnapshot;
  mutatesLedger: false;
};

export function isPurchaseWhenMonths(value: number): value is PurchaseWhenMonths {
  return value === 0 || value === 1 || value === 3;
}

/**
 * Deterministic “can I buy this?” check.
 * Uses liquid cash now + average monthly leftover over the wait horizon.
 * Never writes ledger data.
 */
export function evaluatePurchaseCheck(
  snapshot: PurchaseCheckSnapshot,
  input: PurchaseCheckInput
): PurchaseCheckResult {
  const itemName = input.itemName.trim();
  if (!itemName || itemName.length > 80) {
    throw new Error("VALIDATION");
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error("VALIDATION");
  }
  if (!isPurchaseWhenMonths(input.whenMonths)) {
    throw new Error("VALIDATION");
  }

  const monthlySpare = snapshot.avgIncome - snapshot.avgExpense;
  const reasons: PurchaseReasonCode[] = ["READ_ONLY"];
  const assumptions = [
    "Simulation only — does not mutate ledger, goals, or payday allocation.",
    `Rules ${PURCHASE_CHECK_RULES_VERSION}.`,
    snapshot.usedCurrentPeriodFallback
      ? "Averages fall back to the current period because the last 3 cycles have no history."
      : `Averages use up to ${snapshot.historyMonthsUsed} completed cycle(s).`,
    "Buy-now uses current liquid cash. Waiting adds average monthly leftover (income − expenses).",
    `Safety buffer targets ${PURCHASE_BUFFER_MONTHS} months of essential spending after purchase.`,
  ];

  if (snapshot.usedCurrentPeriodFallback) {
    reasons.push("HISTORY_FALLBACK_CURRENT");
  } else if (snapshot.historyMonthsUsed > 0 && snapshot.historyMonthsUsed < 3) {
    reasons.push("HISTORY_THIN");
    reasons.push("HISTORY_USED");
  } else if (snapshot.historyMonthsUsed >= 3) {
    reasons.push("HISTORY_USED");
  }

  const hasAnySignal =
    snapshot.historyMonthsUsed > 0 ||
    snapshot.avgIncome > 0 ||
    snapshot.avgExpense > 0 ||
    snapshot.liquidAssets > 0;

  const essentialMonthly =
    snapshot.essentialMonthly != null && snapshot.essentialMonthly > 0
      ? snapshot.essentialMonthly
      : null;
  if (essentialMonthly == null) {
    reasons.push("ESSENTIALS_UNKNOWN");
  }

  const bufferAmount =
    essentialMonthly != null ? essentialMonthly * PURCHASE_BUFFER_MONTHS : 0;
  const projectedLiquid =
    snapshot.liquidAssets + input.whenMonths * monthlySpare;
  const cashAfter = projectedLiquid - input.amount;
  const coverageMonthsAfter =
    essentialMonthly != null
      ? calculateEmergencyCoverageMonths(Math.max(0, cashAfter), essentialMonthly)
      : null;

  if (monthlySpare < 0) {
    reasons.push("SPARE_NEGATIVE");
  }

  let suggestedWaitMonths: number | null = 0;
  const cashNeededToKeepBuffer = input.amount + bufferAmount;
  if (snapshot.liquidAssets >= cashNeededToKeepBuffer) {
    suggestedWaitMonths = 0;
  } else if (monthlySpare <= 0) {
    suggestedWaitMonths = null;
    reasons.push("WAIT_DOES_NOT_HELP");
  } else {
    suggestedWaitMonths = Math.ceil(
      (cashNeededToKeepBuffer - snapshot.liquidAssets) / monthlySpare
    );
    if (suggestedWaitMonths > input.whenMonths) {
      reasons.push("WAIT_HELPS");
    }
  }

  let verdict: PurchaseVerdict;
  if (!hasAnySignal) {
    verdict = "INSUFFICIENT_DATA";
  } else if (cashAfter < 0) {
    verdict = "RISKY";
    reasons.push("CASH_AFTER_NEGATIVE");
  } else if (essentialMonthly != null && cashAfter < bufferAmount) {
    verdict = "TIGHT";
    reasons.push("CASH_AFTER_BELOW_BUFFER");
  } else {
    verdict = "SAFE";
    reasons.push("BUFFER_KEPT");
  }

  return {
    rulesVersion: PURCHASE_CHECK_RULES_VERSION,
    itemName,
    amount: input.amount,
    whenMonths: input.whenMonths,
    verdict,
    monthlySpare,
    liquidNow: snapshot.liquidAssets,
    projectedLiquid,
    cashAfter,
    bufferAmount,
    bufferMonths: PURCHASE_BUFFER_MONTHS,
    coverageMonthsAfter,
    suggestedWaitMonths,
    reasons: [...new Set(reasons)],
    assumptions,
    snapshot: {
      ...snapshot,
      monthlySpare,
    },
    mutatesLedger: false,
  };
}
