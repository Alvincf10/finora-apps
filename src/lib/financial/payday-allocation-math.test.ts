import { describe, expect, it } from "vitest";
import {
  clampManualLeftoverCash,
  computePaydayCashSummary,
  resolveAvailableLeftoverCash,
  sumObligationCash,
} from "@/lib/financial/payday-allocation-math";
import {
  buildPaydayLeftoverEnvelopes,
  countsAgainstCashTotal,
  resolvePaydayLeftoverCash,
  sumCashAllocated,
} from "@/lib/financial/payday-leftover";
import {
  resolveFixedReserveFunding,
  sumCashAllocatedWithFixedFunding,
} from "@/lib/financial/payday-fixed-funding";

/**
 * PRD scenarios 1–3 + leftover invariants — pure math, no DB.
 */
describe("PRD Scenario 1 — obligations covered", () => {
  const totalIn = 10_000_000;
  const envelopes = [
    { kind: "CC_STATEMENT", amount: 1_000_000 },
    { kind: "DEBT", amount: 2_000_000 },
    { kind: "FIXED", amount: 3_000_000, paid: false },
  ];
  const funding = resolveFixedReserveFunding(500_000, 3_000_000);

  it("fixed shortfall is 2.5jt; obligation cash = 5.5jt", () => {
    expect(funding.fundedAmount).toBe(500_000);
    expect(funding.shortfall).toBe(2_500_000);
    expect(sumObligationCash(envelopes, funding)).toBe(5_500_000);
  });

  it("leftover pot is positive; funded cash ≤ totalIn; no shortfall", () => {
    const available = resolveAvailableLeftoverCash({
      totalIn,
      obligationCash: 5_500_000,
      spendableCash: totalIn,
      planningAhead: true,
    });
    expect(available).toBe(4_500_000);

    const leftovers = buildPaydayLeftoverEnvelopes({
      leftoverCash: available,
      currency: "IDR",
      priorityGoal: {
        id: "g1",
        name: "Basic",
        targetAmount: 10_000_000,
        currentAmount: 0,
      },
      ccSpendCap: 1_000_000,
    });

    const all = [...envelopes, ...leftovers];
    const summary = computePaydayCashSummary({
      totalIn,
      envelopes: all,
      fixedFunding: funding,
    });

    expect(summary.cashShortfall).toBe(0);
    expect(summary.fundedCash).toBeLessThanOrEqual(totalIn);
    expect(summary.fundedCash).toBe(totalIn);
    expect(summary.remainingCash).toBe(0);
    expect(sumCashAllocated(leftovers)).toBe(4_500_000);
    expect(
      leftovers.find((e) => e.kind === "CC_SPEND_CAP")?.amount
    ).toBe(1_000_000);
    expect(countsAgainstCashTotal("CC_SPEND_CAP")).toBe(false);
  });
});

describe("PRD Scenario 2 — cash insufficient", () => {
  const totalIn = 8_000_000;
  const envelopes = [
    { kind: "CC_STATEMENT", amount: 2_000_000 },
    { kind: "DEBT", amount: 4_000_000 },
    { kind: "FIXED", amount: 3_000_000, paid: false },
  ];
  const funding = resolveFixedReserveFunding(0, 3_000_000);

  it("obligation exceeds cash; shortfall explicit; no discretionary leftover", () => {
    expect(funding.shortfall).toBe(3_000_000);
    const obligationCash = sumObligationCash(envelopes, funding);
    expect(obligationCash).toBe(9_000_000);

    const available = resolveAvailableLeftoverCash({
      totalIn,
      obligationCash,
      spendableCash: totalIn,
      planningAhead: true,
    });
    expect(available).toBe(0);

    const leftovers = buildPaydayLeftoverEnvelopes({
      leftoverCash: available,
      currency: "IDR",
      priorityGoal: {
        id: "g1",
        name: "Basic",
        targetAmount: 10_000_000,
        currentAmount: 0,
      },
      ccSpendCap: 0,
    });
    expect(leftovers.filter((e) => countsAgainstCashTotal(e.kind))).toHaveLength(
      0
    );

    const summary = computePaydayCashSummary({
      totalIn,
      envelopes,
      fixedFunding: funding,
    });
    expect(summary.cashShortfall).toBe(1_000_000);
    expect(summary.fundedCash).toBe(8_000_000);
    expect(summary.fundedCash).toBeLessThanOrEqual(totalIn);
    expect(summary.claimedCash).toBe(9_000_000);
    expect(summary.remaining).toBe(-1_000_000);
    expect(summary.remainingCash).toBe(0);
    // Full obligation amounts still present for UI display.
    expect(envelopes.find((e) => e.kind === "FIXED")?.amount).toBe(3_000_000);
  });
});

describe("PRD Scenario 3 — partial fixed reserve", () => {
  const totalIn = 8_000_000;
  const otherObligations = 2_000_000;
  const envelopes = [
    { kind: "DEBT", amount: otherObligations },
    { kind: "FIXED", amount: 3_000_000, paid: false },
  ];
  const funding = resolveFixedReserveFunding(1_000_000, 3_000_000);

  it("reserve funds 1jt; shortfall 2jt; reserve not free cash", () => {
    expect(funding.fundedAmount).toBe(1_000_000);
    expect(funding.shortfall).toBe(2_000_000);

    const obligationCash = sumObligationCash(envelopes, funding);
    expect(obligationCash).toBe(4_000_000);

    const claimed = sumCashAllocatedWithFixedFunding(
      envelopes,
      funding,
      countsAgainstCashTotal
    );
    expect(claimed).toBe(4_000_000);

    const summary = computePaydayCashSummary({
      totalIn,
      envelopes,
      fixedFunding: funding,
    });
    expect(summary.cashShortfall).toBe(0);
    expect(summary.fundedCash).toBe(4_000_000);
    expect(summary.remainingCash).toBe(4_000_000);
  });
});

describe("PRD Scenario 6 — leftover envelopes", () => {
  it("goals + wallet + living never exceed leftover cash", () => {
    const leftoverCash = 4_000_000;
    const envelopes = buildPaydayLeftoverEnvelopes({
      leftoverCash,
      currency: "IDR",
      priorityGoal: {
        id: "g1",
        name: "Basic",
        targetAmount: 10_000_000,
        currentAmount: 0,
      },
      ccSpendCap: 7_500_000,
    });
    expect(sumCashAllocated(envelopes)).toBe(leftoverCash);
  });

  it("no eligible goals → no GOALS envelope; rest to wallet + living", () => {
    const envelopes = buildPaydayLeftoverEnvelopes({
      leftoverCash: 1_000_000,
      currency: "IDR",
      priorityGoal: null,
      ccSpendCap: 0,
    });
    expect(envelopes.find((e) => e.kind === "GOALS")).toBeUndefined();
    expect(sumCashAllocated(envelopes)).toBe(1_000_000);
  });

  it("clamps manual leftover cash that exceeds available pot", () => {
    const available = 500_000;
    const clamped = clampManualLeftoverCash(
      [
        {
          key: "living",
          label: "Manual living",
          amount: 2_000_000,
          source: "MANUAL",
          kind: "LIVING",
        },
        {
          key: "cc_spend_cap",
          label: "CC",
          amount: 9_000_000,
          source: "MANUAL",
          kind: "CC_SPEND_CAP",
        },
      ],
      available
    );
    expect(clamped.find((e) => e.kind === "LIVING")?.amount).toBe(500_000);
    expect(clamped.find((e) => e.kind === "CC_SPEND_CAP")?.amount).toBe(
      9_000_000
    );
  });

  it("spendable cash smaller than planned leftover is capped when not planning ahead", () => {
    expect(
      resolvePaydayLeftoverCash({
        totalIn: 10_000_000,
        obligatedAmount: 5_000_000,
        spendableCash: 200_000,
        planningAhead: false,
      })
    ).toBe(200_000);
  });

  it("zero leftover → no cash discretionary envelopes", () => {
    const envelopes = buildPaydayLeftoverEnvelopes({
      leftoverCash: 0,
      currency: "IDR",
      priorityGoal: {
        id: "g1",
        name: "Basic",
        targetAmount: 10_000_000,
        currentAmount: 0,
      },
      ccSpendCap: 3_000_000,
    });
    expect(sumCashAllocated(envelopes)).toBe(0);
    expect(envelopes.find((e) => e.kind === "CC_SPEND_CAP")?.amount).toBe(
      3_000_000
    );
  });
});

describe("fundedCash invariant", () => {
  it("never exceeds totalIn even when claimed obligations are higher", () => {
    const summary = computePaydayCashSummary({
      totalIn: 1_000_000,
      envelopes: [
        { kind: "DEBT", amount: 800_000 },
        { kind: "CC_STATEMENT", amount: 500_000 },
        { kind: "FIXED", amount: 400_000 },
        { kind: "LIVING", amount: 100_000 },
      ],
      fixedFunding: { shortfall: 400_000 },
    });
    expect(summary.fundedCash).toBeLessThanOrEqual(summary.totalIn);
    expect(summary.cashShortfall).toBeGreaterThan(0);
  });
});
