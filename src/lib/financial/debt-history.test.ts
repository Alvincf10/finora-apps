import { describe, expect, it } from "vitest";
import {
  buildPaymentMonthlySeries,
  groupDebtHistoryByMonth,
  sortDebtHistoryNewestFirst,
  sumDebtHistoryMonthTotals,
  sumPaymentHistoryMonthTotals,
} from "@/lib/financial/debt-history";

describe("sortDebtHistoryNewestFirst", () => {
  it("orders by sortAt descending", () => {
    const sorted = sortDebtHistoryNewestFirst([
      { id: "a", sortAt: "2026-10-23T00:00:00.000Z" },
      { id: "b", sortAt: "2026-11-25T07:11:49.000Z" },
      { id: "c", sortAt: "2026-11-25T07:11:56.000Z" },
    ]);
    expect(sorted.map((x) => x.id)).toEqual(["c", "b", "a"]);
  });
});

describe("groupDebtHistoryByMonth", () => {
  it("groups newest month first and keeps newest-paid order inside", () => {
    const groups = groupDebtHistoryByMonth(
      [
        { id: "oct", sortAt: "2026-10-23T00:00:00.000Z" },
        { id: "nov-early", sortAt: "2026-11-25T07:11:49.000Z" },
        { id: "nov-late", sortAt: "2026-11-25T07:20:00.000Z" },
      ],
      "id-ID"
    );

    expect(groups.map((g) => g.key)).toEqual(["2026-11", "2026-10"]);
    expect(groups[0].items.map((i) => i.id)).toEqual(["nov-late", "nov-early"]);
    expect(groups[0].label.toLowerCase()).toContain("2026");
  });
});

describe("sumDebtHistoryMonthTotals", () => {
  it("sums original amounts per currency", () => {
    expect(
      sumDebtHistoryMonthTotals([
        { originalAmount: 100_000, currency: "IDR" },
        { originalAmount: 250_000, currency: "IDR" },
        { originalAmount: 50, currency: "EUR" },
      ])
    ).toEqual([
      { currency: "IDR", total: 350_000 },
      { currency: "EUR", total: 50 },
    ]);
  });
});

describe("sumPaymentHistoryMonthTotals", () => {
  it("sums payment amounts per currency", () => {
    expect(
      sumPaymentHistoryMonthTotals([
        { amount: 100_000, currency: "IDR" },
        { amount: 50_000, currency: "IDR" },
      ])
    ).toEqual([{ currency: "IDR", total: 150_000 }]);
  });
});

describe("buildPaymentMonthlySeries", () => {
  it("fills last N months including zeros", () => {
    const series = buildPaymentMonthlySeries(
      [
        { date: "2026-11-10T00:00:00.000Z", amount: 100, currency: "IDR" },
        { date: "2026-09-01T00:00:00.000Z", amount: 50, currency: "IDR" },
      ],
      "IDR",
      3,
      new Date(2026, 10, 15), // Nov 2026
      "en-US"
    );
    expect(series).toHaveLength(3);
    expect(series.map((s) => s.key)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(series[0].amount).toBe(50);
    expect(series[1].amount).toBe(0);
    expect(series[2].amount).toBe(100);
  });
});
