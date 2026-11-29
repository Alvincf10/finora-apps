/**
 * Pure settle guards (no DB) — used by API, record-* services, and unit tests.
 *
 * Settle amount is always the envelope pay amount (bill / contribution),
 * never payday claimedCash / allocated / obligation totals.
 */

export const INSUFFICIENT_FUNDS_CODE = "INSUFFICIENT_FUNDS";

export type SettleEnvelopeSnapshot = {
  key: string;
  paymentTransactionId?: string | null;
  paid?: boolean;
};

/** True when this envelope already has a recorded payment transaction. */
export function isEnvelopeAlreadySettled(
  envelopes: SettleEnvelopeSnapshot[],
  envelopeKey: string
): boolean {
  const existing = envelopes.find((e) => e.key === envelopeKey);
  return Boolean(existing?.paymentTransactionId);
}

export function assertPositiveSettleAmount(amount: number): void {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("Settle amount must be a positive integer");
  }
}

export function fundingCoversAmount(
  fundingBalance: number,
  amount: number
): boolean {
  return fundingBalance >= amount;
}

/**
 * Hard stop: funding account balance must cover the settle pay amount.
 * Does not consult payday claimed/allocated totals.
 */
export function assertFundingCoversAmount(
  fundingBalance: number,
  amount: number
): void {
  assertPositiveSettleAmount(amount);
  if (!fundingCoversAmount(fundingBalance, amount)) {
    throw new Error(
      `${INSUFFICIENT_FUNDS_CODE}: balance ${fundingBalance} cannot cover settle amount ${amount}`
    );
  }
}

/**
 * Resolve the amount that will actually be posted as a payment transaction.
 * Caps by optional instrument limits (e.g. debt remaining) — never by
 * payday claimedCash / allocated.
 */
export function resolveSettlePayAmount(input: {
  requestedAmount: number;
  /** Cap from the instrument (debt remaining, etc.). */
  maxPayable?: number;
}): number {
  assertPositiveSettleAmount(input.requestedAmount);
  const cap =
    input.maxPayable == null
      ? input.requestedAmount
      : Math.max(0, Math.floor(input.maxPayable));
  const amount = Math.min(input.requestedAmount, cap);
  if (amount <= 0) {
    throw new Error("Settle amount resolves to zero");
  }
  return amount;
}

export function isInsufficientFundsError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.startsWith(INSUFFICIENT_FUNDS_CODE);
}
