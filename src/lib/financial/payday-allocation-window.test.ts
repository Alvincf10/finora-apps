import { describe, expect, it } from "vitest";
import { resolveManualCycleSalary } from "@/lib/financial/payday-salary";
import {
  getPayCycleBounds,
  isDueOnFollowingPayday,
  resolveAllocationDebtWindow,
  resolveNextPeriodDebtWindow,
  resolvePaydayTargetCycle,
} from "@/lib/financial/pay-cycle-bounds";

describe("resolveManualCycleSalary", () => {
  it("starts at 0 on fresh / reset (never Settings auto-fill)", () => {
    expect(resolveManualCycleSalary(null, false)).toBe(0);
    expect(resolveManualCycleSalary({ salary: 8_150_000 }, false)).toBe(0);
  });

  it("keeps saved manual amount when loading an existing allocation", () => {
    expect(resolveManualCycleSalary({ salary: 8_150_000 }, true)).toBe(
      8_150_000
    );
    expect(resolveManualCycleSalary({ salary: null }, true)).toBe(0);
  });
});

describe("resolvePaydayTargetCycle", () => {
  it("defaults to next mid-cycle (prepare upcoming paycheck)", () => {
    const mid = new Date(2026, 10, 15);
    const resolved = resolvePaydayTargetCycle(25, mid, "auto");
    expect(resolved.target).toBe("next");
    expect(resolved.cycle.label).toContain("Nov");
    expect(resolved.currentCycle.label).toContain("Okt");
  });

  it("stays on current on the payday that starts the cycle", () => {
    const payday = new Date(2026, 9, 23, 12);
    const resolved = resolvePaydayTargetCycle(25, payday, "auto");
    expect(resolved.target).toBe("current");
    expect(resolved.cycle.start.getDate()).toBe(23);
  });

  it("honors explicit current / next preference", () => {
    const mid = new Date(2026, 10, 15);
    expect(resolvePaydayTargetCycle(25, mid, "current").target).toBe("current");
    expect(resolvePaydayTargetCycle(25, mid, "next").target).toBe("next");
  });
});

describe("resolveNextPeriodDebtWindow", () => {
  it("points Debts upcoming at the next paycheck (25 Des – 24 Jan)", () => {
    const mid = new Date(2026, 11, 18, 12);
    const { cycle } = resolveNextPeriodDebtWindow(25, mid);
    expect(cycle.start.getDate()).toBe(25);
    expect(cycle.start.getMonth()).toBe(11); // Des
    expect(cycle.end.getDate()).toBe(24);
    expect(cycle.end.getMonth()).toBe(0); // Jan
  });
});

describe("resolveAllocationDebtWindow", () => {
  it("extends through calendar month-end so late-month dues (kredivo 27) count", () => {
    // Cycle 25 Nov – 24 Des; kredivo due 27 Des must still be funded.
    const cycle = getPayCycleBounds(25, new Date(2026, 10, 26));
    const window = resolveAllocationDebtWindow(cycle);
    expect(window.start.getTime()).toBe(cycle.start.getTime());
    expect(window.end.getFullYear()).toBe(2026);
    expect(window.end.getMonth()).toBe(11); // Desember
    expect(window.end.getDate()).toBe(31);
  });

  it("includes Nov 27 when funding the Oct→Nov cycle", () => {
    const cycle = getPayCycleBounds(25, new Date(2026, 10, 10));
    const window = resolveAllocationDebtWindow(cycle);
    expect(cycle.end.getDate()).toBe(24);
    expect(cycle.end.getMonth()).toBe(10); // Nov
    expect(window.end.getDate()).toBe(30);
    expect(window.end.getMonth()).toBe(10);
  });
});

describe("isDueOnFollowingPayday", () => {
  it("excludes next payday dues (rupiah cepat 25 Des) from Nov paycheck", () => {
    const cycle = getPayCycleBounds(25, new Date(2026, 10, 26));
    expect(isDueOnFollowingPayday(new Date(2026, 11, 25), cycle)).toBe(true);
    expect(isDueOnFollowingPayday(new Date(2026, 11, 24), cycle)).toBe(false);
    expect(isDueOnFollowingPayday(new Date(2026, 11, 27), cycle)).toBe(false);
  });

  it("PRD Scenario 5 — day before / on / after following payday", () => {
    // Cycle starting 25 Nov 2026 → ends day before next payday (25 Des).
    const cycle = getPayCycleBounds(25, new Date(2026, 10, 26));
    const following = new Date(cycle.end);
    following.setDate(following.getDate() + 1);
    following.setHours(0, 0, 0, 0);

    const dayBefore = new Date(following);
    dayBefore.setDate(dayBefore.getDate() - 1);
    const dayAfter = new Date(following);
    dayAfter.setDate(dayAfter.getDate() + 1);

    expect(isDueOnFollowingPayday(dayBefore, cycle)).toBe(false);
    expect(isDueOnFollowingPayday(following, cycle)).toBe(true);
    expect(isDueOnFollowingPayday(dayAfter, cycle)).toBe(false);
    // Late-month after following payday stays in extended window, not excluded
    // by following-payday rule (e.g. 27 Des).
    expect(isDueOnFollowingPayday(new Date(2026, 11, 27), cycle)).toBe(false);
    const window = resolveAllocationDebtWindow(cycle);
    expect(new Date(2026, 11, 27).getTime()).toBeLessThanOrEqual(
      window.end.getTime()
    );
  });
});

describe("PRD Scenario 4 — weekend payday cycle continuity", () => {
  it("Saturday/Sunday nominal payday → Friday; no gap before next cycle", () => {
    // Oct 25 2026 = Sunday → Fri 23
    const oct = getPayCycleBounds(25, new Date(2026, 9, 23, 12));
    expect(oct.start.getDate()).toBe(23);
    expect(oct.end.getDate()).toBe(24);
    expect(oct.end.getMonth()).toBe(10);

    // Next cycle starts 25 Nov (Wed) — day after Oct cycle end
    const nextStart = new Date(oct.end);
    nextStart.setDate(nextStart.getDate() + 1);
    nextStart.setHours(0, 0, 0, 0);
    const nov = getPayCycleBounds(25, nextStart);
    expect(nov.start.getDate()).toBe(25);
    expect(nov.start.getMonth()).toBe(10);
    expect(nov.start.getTime()).toBe(nextStart.getTime());
  });

  it("weekday payday unchanged", () => {
    const cycle = getPayCycleBounds(25, new Date(2026, 10, 25, 12));
    expect(cycle.start.getDate()).toBe(25);
  });
});
