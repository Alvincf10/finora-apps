import { describe, expect, it } from "vitest";
import {
  getPayCycleBounds,
  resolvePaydayTargetCycle,
} from "@/lib/financial/pay-cycle-bounds";

/**
 * FIXED settle must use the same cycle resolver as Payday UI / allocation,
 * not bare getPayCycleBounds (always "current").
 */
describe("FIXED cycle consistency with Payday UI", () => {
  it("mid-cycle auto target is next — differs from bare current bounds", () => {
    const mid = new Date(2026, 10, 15, 12);
    const ui = resolvePaydayTargetCycle(25, mid, "auto");
    const legacyCurrent = getPayCycleBounds(25, mid);

    expect(ui.target).toBe("next");
    expect(ui.cycle.start.getTime()).toBe(ui.nextCycle.start.getTime());
    expect(ui.cycle.start.getTime()).not.toBe(legacyCurrent.start.getTime());
    expect(legacyCurrent.start.getTime()).toBe(ui.currentCycle.start.getTime());
  });

  it("explicit current matches getPayCycleBounds", () => {
    const mid = new Date(2026, 10, 15, 12);
    const resolved = resolvePaydayTargetCycle(25, mid, "current");
    const bounds = getPayCycleBounds(25, mid);
    expect(resolved.target).toBe("current");
    expect(resolved.cycle.start.getTime()).toBe(bounds.start.getTime());
    expect(resolved.cycle.end.getTime()).toBe(bounds.end.getTime());
  });

  it("on payday day, auto stays on current (same as bounds)", () => {
    const payday = new Date(2026, 9, 23, 12); // adjusted Oct payday
    const ui = resolvePaydayTargetCycle(25, payday, "auto");
    const bounds = getPayCycleBounds(25, payday);
    expect(ui.target).toBe("current");
    expect(ui.cycle.start.getTime()).toBe(bounds.start.getTime());
  });
});
