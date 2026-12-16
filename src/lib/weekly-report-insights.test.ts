import { describe, expect, it } from "vitest";
import { buildWeeklyInsights } from "@/lib/weekly-report-insights";

describe("buildWeeklyInsights", () => {
  it("reports spend-down and top-share from calculated inputs", () => {
    const insights = buildWeeklyInsights({
      expenseChangePercent: -84,
      expenses: 122_900,
      overCount: 0,
      topCategoryName: "Food",
      topCategoryShare: 73.2,
      budgetPacePercent: 41,
    });

    expect(insights.map((i) => i.id)).toEqual([
      "wow-down",
      "top-share",
      "no-watch",
    ]);
    expect(insights[0]?.params).toEqual({ pct: 84 });
  });

  it("flags hot monthly pace", () => {
    const insights = buildWeeklyInsights({
      expenseChangePercent: 5,
      expenses: 500_000,
      overCount: 2,
      topCategoryName: "Food",
      topCategoryShare: 30,
      budgetPacePercent: 105,
    });
    expect(insights.some((i) => i.id === "pace-hot")).toBe(true);
    expect(insights.find((i) => i.id === "pace-hot")?.severity).toBe("critical");
  });

  it("falls back to stable when nothing notable", () => {
    expect(
      buildWeeklyInsights({
        expenseChangePercent: 2,
        expenses: 50_000,
        overCount: 0,
        topCategoryName: "Food",
        topCategoryShare: 20,
        budgetPacePercent: 40,
      })
    ).toEqual([
      {
        id: "no-watch",
        severity: "info",
        titleKey: "reports.weeklyInsightNoWatch",
      },
    ]);
  });
});
