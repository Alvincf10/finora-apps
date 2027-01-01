import { describe, expect, it } from "vitest";
import {
  evaluatePurchaseCheck,
  type PurchaseCheckSnapshot,
} from "@/lib/financial/decision/purchase-check";

const snapshot: PurchaseCheckSnapshot = {
  currency: "IDR",
  historyMonthsUsed: 3,
  usedCurrentPeriodFallback: false,
  avgIncome: 10_000_000,
  avgExpense: 7_000_000,
  monthlySpare: 3_000_000,
  liquidAssets: 12_000_000,
  essentialMonthly: 4_000_000,
  emergencyFund: 8_000_000,
};

describe("evaluatePurchaseCheck", () => {
  it("is deterministic and never mutates the ledger", () => {
    const input = { itemName: "Laptop", amount: 5_000_000, whenMonths: 0 as const };
    const a = evaluatePurchaseCheck(snapshot, input);
    const b = evaluatePurchaseCheck(snapshot, input);
    expect(a).toEqual(b);
    expect(a.mutatesLedger).toBe(false);
    expect(a.reasons).toContain("READ_ONLY");
  });

  it("marks a purchase SAFE when cash after still covers the 3-month buffer", () => {
    // buffer = 12_000_000; liquid 20jt - 5jt = 15jt >= 12jt
    const result = evaluatePurchaseCheck(
      { ...snapshot, liquidAssets: 20_000_000 },
      { itemName: "Laptop", amount: 5_000_000, whenMonths: 0 }
    );
    expect(result.verdict).toBe("SAFE");
    expect(result.cashAfter).toBe(15_000_000);
    expect(result.reasons).toContain("BUFFER_KEPT");
  });

  it("marks TIGHT when cash stays positive but eats the buffer", () => {
    // 12jt - 5jt = 7jt < 12jt buffer, still > 0
    const result = evaluatePurchaseCheck(snapshot, {
      itemName: "Laptop",
      amount: 5_000_000,
      whenMonths: 0,
    });
    expect(result.verdict).toBe("TIGHT");
    expect(result.cashAfter).toBe(7_000_000);
    expect(result.reasons).toContain("CASH_AFTER_BELOW_BUFFER");
  });

  it("marks RISKY when buying now would make cash negative", () => {
    const result = evaluatePurchaseCheck(snapshot, {
      itemName: "Motor",
      amount: 15_000_000,
      whenMonths: 0,
    });
    expect(result.verdict).toBe("RISKY");
    expect(result.cashAfter).toBe(-3_000_000);
    expect(result.reasons).toContain("CASH_AFTER_NEGATIVE");
  });

  it("lets waiting add average monthly leftover before the purchase", () => {
    // spare 3jt; wait 3 months → projected 12jt + 9jt = 21jt; after 15jt purchase = 6jt
    const result = evaluatePurchaseCheck(snapshot, {
      itemName: "Motor",
      amount: 15_000_000,
      whenMonths: 3,
    });
    expect(result.projectedLiquid).toBe(21_000_000);
    expect(result.cashAfter).toBe(6_000_000);
    expect(result.verdict).toBe("TIGHT");
  });

  it("suggests waiting when leftover cash can rebuild the buffer", () => {
    const result = evaluatePurchaseCheck(snapshot, {
      itemName: "Laptop",
      amount: 5_000_000,
      whenMonths: 0,
    });
    // need 5jt + 12jt buffer = 17jt; liquid 12jt; spare 3jt → ceil(5/3) = 2
    expect(result.suggestedWaitMonths).toBe(2);
    expect(result.reasons).toContain("WAIT_HELPS");
  });

  it("does not pretend waiting helps when monthly leftover is negative", () => {
    const result = evaluatePurchaseCheck(
      {
        ...snapshot,
        avgIncome: 6_000_000,
        avgExpense: 7_000_000,
        monthlySpare: -1_000_000,
      },
      { itemName: "HP", amount: 4_000_000, whenMonths: 0 }
    );
    expect(result.monthlySpare).toBe(-1_000_000);
    expect(result.suggestedWaitMonths).toBeNull();
    expect(result.reasons).toContain("WAIT_DOES_NOT_HELP");
    expect(result.reasons).toContain("SPARE_NEGATIVE");
  });

  it("returns INSUFFICIENT_DATA when there is no cash and no history", () => {
    const result = evaluatePurchaseCheck(
      {
        ...snapshot,
        historyMonthsUsed: 0,
        usedCurrentPeriodFallback: true,
        avgIncome: 0,
        avgExpense: 0,
        monthlySpare: 0,
        liquidAssets: 0,
        essentialMonthly: null,
      },
      { itemName: "Buku", amount: 50_000, whenMonths: 0 }
    );
    expect(result.verdict).toBe("INSUFFICIENT_DATA");
  });

  it("rejects invalid amount or empty name", () => {
    expect(() =>
      evaluatePurchaseCheck(snapshot, {
        itemName: "  ",
        amount: 1_000,
        whenMonths: 0,
      })
    ).toThrow("VALIDATION");
    expect(() =>
      evaluatePurchaseCheck(snapshot, {
        itemName: "Kasur",
        amount: 0,
        whenMonths: 0,
      })
    ).toThrow("VALIDATION");
  });
});
