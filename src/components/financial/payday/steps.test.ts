import { describe, expect, it } from "vitest";
import {
  daysBetween,
  daysLeftUntil,
  STEP_ORDER,
  stepOf,
} from "./steps";

describe("stepOf", () => {
  it("maps envelope kinds to waterfall groups", () => {
    expect(stepOf("DEBT")).toBe("debts");
    expect(stepOf("CC_STATEMENT")).toBe("debts");
    expect(stepOf("FIXED")).toBe("fixed");
    expect(stepOf("GOALS")).toBe("goals");
    expect(stepOf("CASH_BUFFER")).toBe("buffer");
    expect(stepOf("LIVING")).toBe("fun");
    expect(stepOf("CC_SPEND_CAP")).toBe("fun");
    expect(stepOf("OTHER")).toBe("other");
  });
});

describe("STEP_ORDER", () => {
  it("keeps PRD waterfall priority", () => {
    expect(STEP_ORDER.slice(0, 5)).toEqual([
      "debts",
      "fixed",
      "goals",
      "buffer",
      "fun",
    ]);
  });
});

describe("pay-cycle day helpers", () => {
  it("counts inclusive period days", () => {
    expect(daysBetween("2026-11-25T00:00:00.000Z", "2026-12-24T00:00:00.000Z")).toBe(
      30
    );
  });

  it("computes days left from end date", () => {
    const now = new Date("2026-12-10T12:00:00.000Z");
    expect(daysLeftUntil("2026-12-24T00:00:00.000Z", now)).toBe(14);
  });
});
