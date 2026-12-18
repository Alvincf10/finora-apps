import type { PaydayEnvelope, WaterfallStepId } from "./types";

export const STEP_KINDS: Record<WaterfallStepId, string[]> = {
  debts: ["CC_STATEMENT", "DEBT"],
  fixed: ["FIXED"],
  buffer: ["CASH_BUFFER"],
  fun: ["CC_SPEND_CAP", "LIVING"],
  goals: ["GOALS"],
  other: ["OTHER"],
};

/** PRD waterfall order — debts first, spend capacity last. */
export const STEP_ORDER: WaterfallStepId[] = [
  "debts",
  "fixed",
  "goals",
  "buffer",
  "fun",
  "other",
];

export const STEP_NUM: Record<WaterfallStepId, number> = {
  debts: 1,
  fixed: 2,
  goals: 3,
  buffer: 4,
  fun: 5,
  other: 6,
};

/** Distribution bar / legend colors aligned with FINORA accents. */
export const STEP_BAR_COLOR: Record<WaterfallStepId, string> = {
  debts: "bg-amber-500",
  fixed: "bg-sky-500",
  goals: "bg-emerald-500",
  buffer: "bg-violet-500",
  fun: "bg-blue-500",
  other: "bg-muted-foreground/50",
};

export const STEP_ACCENT: Record<WaterfallStepId, string> = {
  debts: "border-l-amber-500",
  fixed: "border-l-sky-500",
  goals: "border-l-emerald-500",
  buffer: "border-l-violet-500",
  fun: "border-l-blue-500",
  other: "border-l-muted-foreground/40",
};

export const STEP_DOT: Record<WaterfallStepId, string> = {
  debts: "bg-amber-500",
  fixed: "bg-sky-500",
  goals: "bg-emerald-500",
  buffer: "bg-violet-500",
  fun: "bg-blue-500",
  other: "bg-muted-foreground",
};

export function stepOf(kind: string): WaterfallStepId {
  for (const id of STEP_ORDER) {
    if (STEP_KINDS[id].includes(kind)) return id;
  }
  return "other";
}

export function kindLabel(kind: string) {
  switch (kind) {
    case "CC_STATEMENT":
      return "CC";
    case "DEBT":
      return "Utang";
    case "FIXED":
      return "Fixed";
    case "CASH_BUFFER":
      return "Dompet";
    case "CC_SPEND_CAP":
      return "Belanja CC";
    case "LIVING":
      return "Debit";
    case "GOALS":
      return "Goal";
    default:
      return kind;
  }
}

export function isPayableEnvelope(env: PaydayEnvelope) {
  return (
    env.kind === "DEBT" ||
    env.kind === "CC_STATEMENT" ||
    env.kind === "FIXED" ||
    env.kind === "GOALS"
  );
}

export function daysBetween(startIso: string, endIso: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const ms = end.getTime() - start.getTime();
  return Math.max(0, Math.round(ms / (1000 * 60 * 60 * 24)) + 1);
}

export function daysLeftUntil(endIso: string, now = new Date()) {
  const end = new Date(endIso);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((end.getTime() - today.getTime()) / 86_400_000));
}

export function formatPaydayDate(iso: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
