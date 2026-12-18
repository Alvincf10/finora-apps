import { describe, expect, it } from "vitest";
import {
  debtProgressPct,
  portfolioFilterMatch,
  resolveDebtVisual,
  sortUpcomingDebtPayments,
  upcomingPayStatus,
} from "@/lib/debt-ui";
import { resolveNextPeriodDebtWindow } from "@/lib/financial/pay-cycle-bounds";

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

describe("sortUpcomingDebtPayments", () => {
  it("keeps only unpaid dues sorted by date then name", () => {
    const rows = sortUpcomingDebtPayments([
      {
        name: "kredivo",
        dueDate: "2026-12-27",
        remainingDue: 723_460,
      },
      {
        name: "ccc",
        dueDate: "2026-12-25",
        remainingDue: 0,
      },
      {
        name: "crustita",
        dueDate: "2026-12-25",
        remainingDue: 161_200,
      },
      {
        name: "fiit",
        dueDate: "2026-12-25",
        remainingDue: 74_415,
      },
    ]);
    expect(rows.map((r) => r.name)).toEqual([
      "crustita",
      "fiit",
      "kredivo",
    ]);
  });
});

describe("resolveNextPeriodDebtWindow", () => {
  it("mid Dec uses next paycheck window through Jan month-end (kredivo 27)", () => {
    const mid = new Date(2026, 11, 18, 12);
    const { cycle, window } = resolveNextPeriodDebtWindow(25, mid);
    expect(cycle.label).toMatch(/Des/);
    expect(cycle.label).toMatch(/Jan/);
    expect(window.start.getTime()).toBe(cycle.start.getTime());
    expect(window.end.getFullYear()).toBe(2027);
    expect(window.end.getMonth()).toBe(0); // Januari
    expect(window.end.getDate()).toBe(31);
    expect(new Date(2026, 11, 27).getTime()).toBeLessThanOrEqual(
      window.end.getTime()
    );
  });
});
