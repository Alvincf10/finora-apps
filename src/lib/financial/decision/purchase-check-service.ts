import {
  buildCategorySpendingSeries,
  getFinancialProfile,
} from "@/lib/financial/phase2-service";
import { getFinancialSummary } from "@/lib/financial/summary";
import type { Period } from "@/lib/financial/summary";
import {
  evaluatePurchaseCheck,
  type PurchaseCheckInput,
  type PurchaseCheckResult,
  type PurchaseCheckSnapshot,
} from "@/lib/financial/decision/purchase-check";
import type { Currency } from "@/types";
import { SavingsGoal } from "@/models/SavingsGoal";

export async function capturePurchaseCheckSnapshot(
  userId: string,
  period: Period
): Promise<PurchaseCheckSnapshot> {
  const [summary, profile, series, emergencyGoals] = await Promise.all([
    getFinancialSummary(userId, period),
    getFinancialProfile(userId, period),
    buildCategorySpendingSeries(userId, period, 3),
    SavingsGoal.find({
      userId,
      status: { $in: ["ACTIVE", "COMPLETED"] },
      goalType: "EMERGENCY_FUND",
    }).lean(),
  ]);

  const currency = summary.currency as Currency;
  const historyMonthsUsed = series.historicalMonthsAvailable;
  const usedCurrentPeriodFallback = historyMonthsUsed === 0;

  const avgIncome = usedCurrentPeriodFallback
    ? summary.income
    : profile.averageMonthlyIncome;
  const avgExpense = usedCurrentPeriodFallback
    ? summary.expense
    : profile.averageMonthlyExpense;

  const essentialMonthly =
    profile.averageEssentialExpense > 0
      ? profile.averageEssentialExpense
      : profile.averageFixedExpense > 0
        ? profile.averageFixedExpense
        : profile.averageMonthlyExpense > 0
          ? profile.averageMonthlyExpense
          : avgExpense > 0
            ? avgExpense
            : null;

  const emergencyFund = emergencyGoals
    .filter((g) => g.currency === currency)
    .reduce((sum, g) => sum + (g.currentAmount ?? 0), 0);

  return {
    currency,
    historyMonthsUsed,
    usedCurrentPeriodFallback,
    avgIncome,
    avgExpense,
    monthlySpare: avgIncome - avgExpense,
    liquidAssets: summary.liquidAssets,
    essentialMonthly,
    emergencyFund,
  };
}

export async function runPurchaseCheck(
  userId: string,
  period: Period,
  input: PurchaseCheckInput
): Promise<PurchaseCheckResult> {
  const snapshot = await capturePurchaseCheckSnapshot(userId, period);
  return evaluatePurchaseCheck(snapshot, input);
}
