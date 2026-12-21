import { describe, expect, it } from "vitest";
import {
  goalFilterMatch,
  goalStatusAfterAmounts,
  projectOverallMonths,
  resolveGoalVisual,
  sortGoals,
} from "@/lib/goal-ui";

describe("resolveGoalVisual", () => {
  it("maps travel and basic savings names", () => {
    expect(typeof resolveGoalVisual("Tiket pesawat jepang").icon).toBe(
      "object"
    );
    expect(resolveGoalVisual("Basic tabungan").fg).toContain("primary");
  });
});

describe("goalFilterMatch", () => {
  it("filters statuses", () => {
    expect(goalFilterMatch("ACTIVE", "active")).toBe(true);
    expect(goalFilterMatch("COMPLETED", "completed")).toBe(true);
    expect(goalFilterMatch("ACTIVE", "completed")).toBe(false);
  });
});

describe("sortGoals", () => {
  it("sorts by nearest target date", () => {
    const sorted = sortGoals(
      [
        {
          name: "B",
          targetAmount: 1,
          currentAmount: 0,
          targetDate: "2027-06-01",
          status: "ACTIVE",
        },
        {
          name: "A",
          targetAmount: 1,
          currentAmount: 0,
          targetDate: "2027-01-01",
          status: "ACTIVE",
        },
      ],
      "nearest"
    );
    expect(sorted[0].name).toBe("A");
  });
});

describe("projectOverallMonths", () => {
  it("projects from ideal monthly capacity", () => {
    expect(
      projectOverallMonths([
        {
          status: "ACTIVE",
          targetAmount: 1_200_000,
          currentAmount: 0,
          idealMonthly: 100_000,
        },
      ])
    ).toBe(12);
  });
});

describe("goalStatusAfterAmounts", () => {
  it("reopens a completed goal when the saved balance is edited down", () => {
    expect(goalStatusAfterAmounts("COMPLETED", 400_000, 10_000_000)).toBe(
      "ACTIVE"
    );
  });

  it("marks the goal complete when the saved balance meets the target", () => {
    expect(goalStatusAfterAmounts("ACTIVE", 10_000_000, 10_000_000)).toBe(
      "COMPLETED"
    );
  });
});
