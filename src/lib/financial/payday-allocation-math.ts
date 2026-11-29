/**
 * Pure payday cash summary — separates obligation vs funded vs shortfall.
 * CC_SPEND_CAP never counts as cash. FIXED cash claim is reserve shortfall only.
 */

import {
  countsAgainstCashTotal,
  type LeftoverEnvelope,
} from "@/lib/financial/payday-leftover";
import {
  sumCashAllocatedWithFixedFunding,
  type FixedReserveFunding,
} from "@/lib/financial/payday-fixed-funding";

export type PaydayCashEnvelope = {
  kind: string;
  amount: number;
  paid?: boolean;
  source?: "AUTO" | "MANUAL";
};

const OBLIGATION_KINDS = new Set(["CC_STATEMENT", "DEBT", "FIXED"]);

export function isObligationKind(kind: string): boolean {
  return OBLIGATION_KINDS.has(kind);
}

export function isLeftoverKind(kind: string): boolean {
  return (
    kind === "CASH_BUFFER" ||
    kind === "CC_SPEND_CAP" ||
    kind === "LIVING" ||
    kind === "GOALS" ||
    kind === "OTHER"
  );
}

/** Cash required for CC + DEBT + FIXED shortfall (not full FIXED display). */
export function sumObligationCash(
  envelopes: PaydayCashEnvelope[],
  funding: Pick<FixedReserveFunding, "shortfall">
): number {
  const obligated = envelopes.filter((e) => isObligationKind(e.kind));
  return sumCashAllocatedWithFixedFunding(
    obligated,
    funding,
    countsAgainstCashTotal
  );
}

/** Discretionary cash envelopes (goals / wallet / living / other). */
export function sumLeftoverCash(envelopes: PaydayCashEnvelope[]): number {
  return envelopes.reduce((sum, e) => {
    if (!isLeftoverKind(e.kind)) return sum;
    if (!countsAgainstCashTotal(e.kind)) return sum;
    return sum + Math.max(0, e.amount);
  }, 0);
}

export type PaydayCashSummary = {
  totalIn: number;
  /** CC + DEBT + FIXED.shortfall */
  obligationCash: number;
  /** GOALS + CASH_BUFFER + LIVING + OTHER (cash only) */
  leftoverCash: number;
  /**
   * Legacy “allocated” claim: obligation + leftover cash envelopes.
   * May exceed totalIn when obligations are underfunded.
   */
  claimedCash: number;
  /** Cash actually covered by totalIn — never exceeds totalIn. */
  fundedCash: number;
  /** max(0, obligationCash - totalIn) */
  cashShortfall: number;
  /** totalIn - claimedCash (may be negative — legacy UI signal). */
  remaining: number;
  /** max(0, totalIn - claimedCash) */
  remainingCash: number;
};

/**
 * Single source for payday cash invariants used by suggestion + UI.
 */
export function computePaydayCashSummary(input: {
  totalIn: number;
  envelopes: PaydayCashEnvelope[];
  fixedFunding: Pick<FixedReserveFunding, "shortfall">;
}): PaydayCashSummary {
  const totalIn = Math.max(0, input.totalIn);
  const obligationCash = sumObligationCash(
    input.envelopes,
    input.fixedFunding
  );
  const leftoverCash = sumLeftoverCash(input.envelopes);
  const claimedCash = sumCashAllocatedWithFixedFunding(
    input.envelopes,
    input.fixedFunding,
    countsAgainstCashTotal
  );
  const cashShortfall = Math.max(0, obligationCash - totalIn);
  const fundedCash = Math.min(totalIn, claimedCash);
  const remaining = totalIn - claimedCash;
  return {
    totalIn,
    obligationCash,
    leftoverCash,
    claimedCash,
    fundedCash,
    cashShortfall,
    remaining,
    remainingCash: Math.max(0, remaining),
  };
}

/**
 * Cap cash manual leftovers so they cannot exceed the leftover pot after
 * obligations. Non-cash (CC_SPEND_CAP) amounts are left unchanged.
 */
export function clampManualLeftoverCash(
  manuals: LeftoverEnvelope[],
  availableLeftoverCash: number
): LeftoverEnvelope[] {
  let room = Math.max(0, availableLeftoverCash);
  const out: LeftoverEnvelope[] = [];
  for (const env of manuals) {
    if (!countsAgainstCashTotal(env.kind)) {
      out.push(env);
      continue;
    }
    const amount = Math.min(Math.max(0, env.amount), room);
    room -= amount;
    if (amount > 0) {
      out.push({ ...env, amount });
    }
  }
  return out;
}

/**
 * Available discretionary cash after obligations, before splitting auto leftovers.
 * Caps by spendable bank cash when not planning ahead.
 */
export function resolveAvailableLeftoverCash(input: {
  totalIn: number;
  obligationCash: number;
  spendableCash: number;
  planningAhead: boolean;
}): number {
  const planned = Math.max(0, input.totalIn - input.obligationCash);
  if (input.planningAhead) return planned;
  return Math.min(planned, Math.max(0, input.spendableCash));
}
