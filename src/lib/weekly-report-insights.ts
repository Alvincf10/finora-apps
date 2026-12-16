/** Deterministic Weekly Report insight cards (display-only). */

export type WeeklyInsightSeverity = "info" | "watch" | "high" | "critical";

export type WeeklyInsight = {
  id: string;
  severity: WeeklyInsightSeverity;
  titleKey: string;
  params?: Record<string, string | number>;
};

export function buildWeeklyInsights(input: {
  expenseChangePercent: number | null;
  expenses: number;
  overCount: number;
  topCategoryName: string | null;
  topCategoryShare: number | null;
  budgetPacePercent: number | null;
}): WeeklyInsight[] {
  const insights: WeeklyInsight[] = [];

  if (input.expenseChangePercent != null) {
    if (input.expenseChangePercent <= -10) {
      insights.push({
        id: "wow-down",
        severity: "info",
        titleKey: "reports.weeklyInsightSpendDown",
        params: { pct: Math.abs(input.expenseChangePercent) },
      });
    } else if (input.expenseChangePercent >= 20) {
      insights.push({
        id: "wow-up",
        severity: "high",
        titleKey: "reports.weeklyInsightSpendUp",
        params: { pct: input.expenseChangePercent },
      });
    }
  }

  if (
    input.topCategoryName &&
    input.topCategoryShare != null &&
    input.topCategoryShare >= 40
  ) {
    insights.push({
      id: "top-share",
      severity: input.topCategoryShare >= 60 ? "watch" : "info",
      titleKey: "reports.weeklyInsightTopShare",
      params: {
        name: input.topCategoryName,
        pct: Math.round(input.topCategoryShare * 10) / 10,
      },
    });
  }

  if (input.overCount === 0 && input.expenses > 0) {
    insights.push({
      id: "no-watch",
      severity: "info",
      titleKey: "reports.weeklyInsightNoWatch",
    });
  } else if (input.overCount > 0) {
    insights.push({
      id: "watch-count",
      severity: input.overCount >= 3 ? "high" : "watch",
      titleKey: "reports.weeklyInsightWatchCount",
      params: { count: input.overCount },
    });
  }

  if (input.budgetPacePercent != null && input.budgetPacePercent >= 80) {
    insights.push({
      id: "pace-hot",
      severity: input.budgetPacePercent >= 100 ? "critical" : "watch",
      titleKey: "reports.weeklyInsightPaceHot",
      params: { pct: Math.round(input.budgetPacePercent * 10) / 10 },
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: "stable",
      severity: "info",
      titleKey: "reports.weeklyInsightStable",
    });
  }

  return insights.slice(0, 4);
}
