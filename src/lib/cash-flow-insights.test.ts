import { describe, expect, it } from "vitest";
import {
  buildCashFlowInsights,
  consecutiveNegativeNets,
  pctChange,
} from "@/lib/cash-flow-insights";

describe("pctChange", () => {
  it("returns null when baseline is zero and current is not", () => {
    expect(pctChange(100, 0)).toBeNull();
  });

  it("returns 0 when both are zero", () => {
    expect(pctChange(0, 0)).toBe(0);
  });

  it("computes percent change against absolute baseline", () => {
    expect(pctChange(120, 100)).toBe(20);
    expect(pctChange(80, 100)).toBe(-20);
  });
});

describe("consecutiveNegativeNets", () => {
  it("counts trailing negatives only", () => {
    expect(consecutiveNegativeNets([1, -2, -3])).toBe(2);
    expect(consecutiveNegativeNets([-1, -2, 3])).toBe(0);
    expect(consecutiveNegativeNets([-1, -2, -3])).toBe(3);
  });
});

describe("buildCashFlowInsights", () => {
  it("emits expense-up and top-share insights from calculated inputs", () => {
    const insights = buildCashFlowInsights({
      months: 6,
      income: 10,
      expense: 20,
      net: -10,
      avgIncome: 10,
      avgExpense: 10,
      avgNet: 0,
      consecutiveNegative: 2,
      topCategoryName: "Debt Payment",
      topCategoryShare: 63.9,
      expenseVsAvgPct: 28.6,
    });

    expect(insights.map((i) => i.id)).toEqual([
      "expense-vs-avg",
      "top-share",
      "neg-streak",
    ]);
    expect(insights[0]?.titleKey).toBe("reports.insightExpenseUp");
    expect(insights[1]?.params).toMatchObject({
      name: "Debt Payment",
      pct: 63.9,
    });
    expect(insights[2]?.severity).toBe("warning");
  });

  it("falls back to stable insight when nothing notable", () => {
    const insights = buildCashFlowInsights({
      months: 6,
      income: 10,
      expense: 8,
      net: 2,
      avgIncome: 10,
      avgExpense: 8,
      avgNet: 2,
      consecutiveNegative: 0,
      topCategoryName: "Food",
      topCategoryShare: 12,
      expenseVsAvgPct: 2,
    });
    expect(insights).toEqual([
      { id: "stable", severity: "info", titleKey: "reports.insightStable" },
    ]);
  });
});
