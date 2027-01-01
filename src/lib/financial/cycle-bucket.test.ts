import { describe, expect, it } from "vitest";
import { getPayCycleForPeriod } from "@/lib/financial/pay-cycle-bounds";
import {
  bucketByCycle,
  cycleIndexForDate,
} from "@/lib/financial/cycle-bucket";

describe("cycleIndexForDate", () => {
  const windows = [
    {
      start: new Date("2026-09-25T00:00:00.000Z"),
      end: new Date("2026-10-24T23:59:59.999Z"),
    },
    {
      start: new Date("2026-10-25T00:00:00.000Z"),
      end: new Date("2026-11-24T23:59:59.999Z"),
    },
  ];

  it("includes both window bounds", () => {
    expect(cycleIndexForDate(windows[0]!.start, windows)).toBe(0);
    expect(cycleIndexForDate(windows[0]!.end, windows)).toBe(0);
    expect(cycleIndexForDate(windows[1]!.start, windows)).toBe(1);
  });

  it("returns -1 outside every window", () => {
    expect(
      cycleIndexForDate(new Date("2026-09-24T23:59:59.999Z"), windows)
    ).toBe(-1);
  });
});

describe("bucketByCycle", () => {
  it("matches independent inclusive pay-cycle queries", () => {
    const periods = [
      { year: 2026, month: 8 },
      { year: 2026, month: 9 },
      { year: 2026, month: 10 },
    ];
    const windows = periods.map((period) => getPayCycleForPeriod(25, period));
    const items = [
      { id: "before", date: new Date(windows[0]!.start.getTime() - 1) },
      { id: "aug-start", date: windows[0]!.start },
      { id: "aug-end", date: windows[0]!.end },
      { id: "sep-start", date: windows[1]!.start },
      { id: "oct-mid", date: new Date(windows[2]!.start.getTime() + 86_400_000) },
      { id: "after", date: new Date(windows[2]!.end.getTime() + 1) },
    ];

    const buckets = bucketByCycle(items, windows);
    for (let i = 0; i < windows.length; i++) {
      const expected = items
        .filter((item) => {
          const t = item.date.getTime();
          return (
            t >= windows[i]!.start.getTime() && t <= windows[i]!.end.getTime()
          );
        })
        .map((item) => item.id);
      expect(buckets[i]?.map((item) => item.id)).toEqual(expected);
    }
  });
});
