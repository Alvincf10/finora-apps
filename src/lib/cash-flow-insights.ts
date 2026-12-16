/** Deterministic Cash Flow insight cards from analytics payload (display-only). */

export type CashFlowInsightSeverity = "info" | "attention" | "warning" | "critical";

export type CashFlowInsight = {
  id: string;
  severity: CashFlowInsightSeverity;
  titleKey: string;
  params?: Record<string, string | number>;
};

export function buildCashFlowInsights(input: {
  months: number;
  income: number;
  expense: number;
  net: number;
  avgIncome: number;
  avgExpense: number;
  avgNet: number;
  consecutiveNegative: number;
  topCategoryName: string | null;
  topCategoryShare: number | null;
  expenseVsAvgPct: number | null;
}): CashFlowInsight[] {
  const insights: CashFlowInsight[] = [];

  if (input.expenseVsAvgPct != null && Math.abs(input.expenseVsAvgPct) >= 10) {
    insights.push({
      id: "expense-vs-avg",
      severity: input.expenseVsAvgPct >= 20 ? "warning" : "attention",
      titleKey:
        input.expenseVsAvgPct >= 0
          ? "reports.insightExpenseUp"
          : "reports.insightExpenseDown",
      params: {
        pct: Math.abs(Math.round(input.expenseVsAvgPct * 10) / 10),
        months: input.months,
      },
    });
  }

  if (
    input.topCategoryName &&
    input.topCategoryShare != null &&
    input.topCategoryShare >= 25
  ) {
    insights.push({
      id: "top-share",
      severity: input.topCategoryShare >= 50 ? "warning" : "attention",
      titleKey: "reports.insightTopShare",
      params: {
        name: input.topCategoryName,
        pct: Math.round(input.topCategoryShare * 10) / 10,
      },
    });
  }

  if (input.consecutiveNegative >= 2) {
    insights.push({
      id: "neg-streak",
      severity: input.consecutiveNegative >= 3 ? "critical" : "warning",
      titleKey: "reports.insightNegStreak",
      params: { count: input.consecutiveNegative },
    });
  } else if (input.net < 0) {
    insights.push({
      id: "neg-net",
      severity: "attention",
      titleKey: "reports.insightNegNet",
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: "stable",
      severity: "info",
      titleKey: "reports.insightStable",
    });
  }

  return insights.slice(0, 4);
}

export function pctChange(current: number, baseline: number): number | null {
  if (baseline === 0) return current === 0 ? 0 : null;
  return ((current - baseline) / Math.abs(baseline)) * 100;
}

export function consecutiveNegativeNets(nets: number[]): number {
  let streak = 0;
  for (let i = nets.length - 1; i >= 0; i--) {
    if (nets[i] < 0) streak += 1;
    else break;
  }
  return streak;
}

export const COMPOSITION_COLORS = [
  "#F5B94C",
  "#35D99A",
  "#A78BFA",
  "#5B9DFF",
  "#F16C78",
  "#91A39A",
  "#EF6C00",
  "#26A69A",
];
