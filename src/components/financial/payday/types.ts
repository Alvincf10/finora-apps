import type { Currency } from "@/types";

export type PaydayEnvelope = {
  key: string;
  label: string;
  amount: number;
  source: "AUTO" | "MANUAL";
  kind: string;
  linkedDebtId?: string;
  linkedAccountId?: string;
  linkedFixedCostId?: string;
  paid?: boolean;
  paymentTransactionId?: string;
};

export type CycleTarget = "current" | "next";

export type PaydayAllocationData = {
  cycle: { start: string; end: string; paydayDay: number; label: string };
  target: CycleTarget;
  currentCycle: { start: string; end: string; label: string };
  nextCycle: { start: string; end: string; label: string };
  currency: Currency;
  salary: number;
  baseSalary: number;
  startingCash: number;
  suggestedStartingCash?: number;
  fixedReserveBalance?: number;
  fixedFunding?: {
    reserve: number;
    fixedTotal: number;
    fundedAmount: number;
    shortfall: number;
    fullyFunded: boolean;
  };
  totalIn: number;
  envelopes: PaydayEnvelope[];
  allocated: number;
  remaining: number;
  obligationCash?: number;
  fundedCash?: number;
  cashShortfall?: number;
  remainingCash?: number;
  configured: boolean;
  existingId: string | null;
  existingStatus: string | null;
  goalAdvice?: {
    goalId: string;
    goalName: string;
    reason: string;
    suggestedAmount: number;
  } | null;
  completeness?: {
    ok: boolean;
    score: number;
    utilizationPct: number;
    issues: string[];
    missingLabels: string[];
  };
};

export type FundingAccount = {
  _id: string;
  name: string;
  type: string;
  currency: Currency;
  currentBalance: number;
  isActive: boolean;
};

export type WaterfallStepId =
  | "debts"
  | "fixed"
  | "buffer"
  | "fun"
  | "goals"
  | "other";

export type WaterfallStep = {
  id: WaterfallStepId;
  items: PaydayEnvelope[];
  total: number;
  cashTotal: number;
  before: number;
  after: number;
  locked: boolean;
  share: number;
};

export type AllocationStatus =
  | "fully_allocated"
  | "under_allocated"
  | "over_allocated"
  | "insufficient_funds";
