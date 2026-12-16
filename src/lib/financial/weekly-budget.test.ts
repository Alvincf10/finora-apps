import { describe, expect, it } from "vitest";
import {
  aggregateWeeklyDailySpend,
  weekKeyFromBounds,
} from "@/lib/financial/weekly-budget";

describe("weekKeyFromBounds", () => {
  it("pads month and monday day to two digits", () => {
    expect(
      weekKeyFromBounds({ year: 2026, month: 1, mondayDay: 5 })
    ).toBe("2026-01-05");
    expect(
      weekKeyFromBounds({ year: 2026, month: 11, mondayDay: 9 })
    ).toBe("2026-11-09");
    expect(
      weekKeyFromBounds({ year: 2025, month: 12, mondayDay: 29 })
    ).toBe("2025-12-29");
  });
});

describe("aggregateWeeklyDailySpend", () => {
  it("buckets expenses Mon–Sun from week start", () => {
    // 2026-12-14 00:00 WIB = Mon
    const weekStart = new Date(Date.UTC(2026, 11, 13, 17, 0, 0));
    const dayMs = 24 * 60 * 60 * 1000;
    const rows = aggregateWeeklyDailySpend(
      [
        { date: new Date(weekStart.getTime() + 0 * dayMs + 1000), amount: 10_000 },
        { date: new Date(weekStart.getTime() + 2 * dayMs + 1000), amount: 25_000 },
        { date: new Date(weekStart.getTime() + 2 * dayMs + 5000), amount: 5_000 },
      ],
      weekStart
    );
    expect(rows).toHaveLength(7);
    expect(rows[0].label).toBe("Sen");
    expect(rows[0].amount).toBe(10_000);
    expect(rows[2].amount).toBe(30_000);
    expect(rows[6].label).toBe("Min");
  });
});
