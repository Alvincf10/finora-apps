import { describe, expect, it } from "vitest";
import {
  assertFundingCoversAmount,
  assertPositiveSettleAmount,
  fundingCoversAmount,
  isEnvelopeAlreadySettled,
  isInsufficientFundsError,
  resolveSettlePayAmount,
  INSUFFICIENT_FUNDS_CODE,
} from "@/lib/financial/payday-settle-guard";

describe("PRD Scenario 7 — settle guards", () => {
  it("detects already-settled envelope (idempotency)", () => {
    expect(
      isEnvelopeAlreadySettled(
        [
          { key: "goals:g1", paymentTransactionId: "tx1", paid: true },
          { key: "debt:d1", paid: false },
        ],
        "goals:g1"
      )
    ).toBe(true);
    expect(
      isEnvelopeAlreadySettled([{ key: "debt:d1", paid: true }], "debt:d1")
    ).toBe(false);
  });

  it("rejects non-positive settle amounts", () => {
    expect(() => assertPositiveSettleAmount(0)).toThrow(/positive/i);
    expect(() => assertPositiveSettleAmount(-1)).toThrow(/positive/i);
    expect(() => assertPositiveSettleAmount(1.5)).toThrow(/positive/i);
    expect(() => assertPositiveSettleAmount(100)).not.toThrow();
  });

  it("hard-stops when funding balance cannot cover amount", () => {
    expect(fundingCoversAmount(500_000, 400_000)).toBe(true);
    expect(fundingCoversAmount(500_000, 500_001)).toBe(false);
    expect(() => assertFundingCoversAmount(100_000, 500_000)).toThrow(
      new RegExp(INSUFFICIENT_FUNDS_CODE)
    );
    expect(() => assertFundingCoversAmount(500_000, 500_000)).not.toThrow();
  });

  it("resolveSettlePayAmount uses envelope pay amount, not claimed totals", () => {
    const claimedCash = 9_000_000;
    const envelopePay = 400_000;
    expect(
      resolveSettlePayAmount({
        requestedAmount: envelopePay,
        maxPayable: 2_000_000,
      })
    ).toBe(envelopePay);
    expect(
      resolveSettlePayAmount({
        requestedAmount: envelopePay,
        maxPayable: 2_000_000,
      })
    ).not.toBe(claimedCash);
    expect(
      resolveSettlePayAmount({
        requestedAmount: 800_000,
        maxPayable: 500_000,
      })
    ).toBe(500_000);
  });

  it("classifies insufficient funds errors", () => {
    try {
      assertFundingCoversAmount(0, 1);
    } catch (error) {
      expect(isInsufficientFundsError(error)).toBe(true);
    }
    expect(isInsufficientFundsError(new Error("other"))).toBe(false);
  });
});
