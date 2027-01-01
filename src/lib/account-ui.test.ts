import { describe, expect, it } from "vitest";
import {
  countByType,
  resolveAccountVisual,
  sortAccounts,
  summarizeAccounts,
  type AccountLike,
} from "@/lib/account-ui";

function acct(
  partial: Partial<AccountLike> & Pick<AccountLike, "_id" | "name" | "type">
): AccountLike {
  return {
    currency: "IDR",
    currentBalance: 0,
    isActive: true,
    ...partial,
  };
}

describe("summarizeAccounts", () => {
  it("separates assets from credit-card liabilities", () => {
    const summary = summarizeAccounts(
      [
        acct({ _id: "1", name: "Cash", type: "CASH", currentBalance: 165_000 }),
        acct({ _id: "2", name: "BCA", type: "BANK", currentBalance: 132_000 }),
        acct({
          _id: "3",
          name: "CC",
          type: "CREDIT_CARD",
          currentBalance: 3_000_000,
        }),
      ],
      "IDR"
    );
    expect(summary.assets).toBe(297_000);
    expect(summary.cashBank).toBe(297_000);
    expect(summary.liabilities).toBe(3_000_000);
    expect(summary.netWorth).toBe(297_000 - 3_000_000);
  });

  it("ignores other currencies and inactive accounts", () => {
    const summary = summarizeAccounts(
      [
        acct({ _id: "1", name: "Cash", type: "CASH", currentBalance: 100 }),
        acct({
          _id: "2",
          name: "EUR",
          type: "BANK",
          currency: "EUR",
          currentBalance: 50,
        }),
        acct({
          _id: "3",
          name: "Old",
          type: "BANK",
          currentBalance: 999,
          isActive: false,
        }),
      ],
      "IDR"
    );
    expect(summary.assets).toBe(100);
  });
});

describe("countByType / sortAccounts / visuals", () => {
  it("counts active accounts by type", () => {
    expect(
      countByType([
        acct({ _id: "1", name: "a", type: "CASH" }),
        acct({ _id: "2", name: "b", type: "BANK" }),
        acct({ _id: "3", name: "c", type: "BANK", isActive: false }),
      ]).BANK
    ).toBe(1);
  });

  it("sorts by balance descending", () => {
    const sorted = sortAccounts(
      [
        acct({ _id: "1", name: "a", type: "CASH", currentBalance: 10 }),
        acct({ _id: "2", name: "b", type: "CASH", currentBalance: 50 }),
      ],
      "balance-desc"
    );
    expect(sorted[0]?._id).toBe("2");
  });

  it("resolves BCA logo", () => {
    expect(resolveAccountVisual("BCA Xpresi", "BANK").logo).toBe(
      "/brands/bca.png"
    );
  });

  it("uses the credit-card icon unless the name matches a brand logo", () => {
    expect(resolveAccountVisual("Credit card", "CREDIT_CARD").logo).toBeUndefined();
    expect(resolveAccountVisual("Visa Platinum", "CREDIT_CARD").logo).toBe(
      "/brands/visa.svg"
    );
    expect(resolveAccountVisual("Mastercard Gold", "CREDIT_CARD").logo).toBe(
      "/brands/mastercard.svg"
    );
  });
});
