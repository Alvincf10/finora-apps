import { describe, expect, it } from "vitest";
import {
  debtProgressPct,
  portfolioFilterMatch,
  resolveDebtVisual,
  upcomingPayStatus,
} from "@/lib/debt-ui";

describe("upcomingPayStatus", () => {
  const now = new Date(2026, 11, 16);

  it("marks paid when remaining due is zero", () => {
    expect(
      upcomingPayStatus({
        dueDate: "2026-12-10",
        remainingDue: 0,
        now,
      })
    ).toBe("paid");
  });

  it("marks overdue and due soon", () => {
    expect(
      upcomingPayStatus({
        dueDate: "2026-12-10",
        remainingDue: 100,
        now,
      })
    ).toBe("overdue");
    expect(
      upcomingPayStatus({
        dueDate: "2026-12-20",
        remainingDue: 100,
        now,
      })
    ).toBe("dueSoon");
  });
});

describe("debtProgressPct", () => {
  it("computes paid share", () => {
    expect(debtProgressPct(1000, 400)).toBe(60);
  });
});

describe("resolveDebtVisual", () => {
  it("detects bnpl and credit card names", () => {
    expect(resolveDebtVisual("Kredivo").typeLabelKey).toBe("debts.typeBnpl");
    expect(resolveDebtVisual("Kartu Kredit (CC)").typeLabelKey).toBe(
      "debts.typeCreditCard"
    );
  });
});

describe("portfolioFilterMatch", () => {
  it("filters statuses", () => {
    expect(portfolioFilterMatch("ACTIVE", "active")).toBe(true);
    expect(portfolioFilterMatch("PAID", "completed")).toBe(true);
    expect(portfolioFilterMatch("ACTIVE", "completed")).toBe(false);
  });
});
