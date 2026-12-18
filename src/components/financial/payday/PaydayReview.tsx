"use client";

import type { PaydayEnvelope } from "./types";
import { countsAgainstCashTotal } from "@/lib/financial/payday-leftover";

type Props = {
  envelopes: PaydayEnvelope[];
  totalIn: number;
  remainingCash: number;
  money: (n: number) => string;
  labels: {
    title: string;
    description: string;
    planned: string;
    actual: string;
    variance: string;
    unpaid: string;
    savings: string;
    remainingCash: string;
    empty: string;
  };
};

function isSettled(e: PaydayEnvelope) {
  return Boolean(e.paid || e.paymentTransactionId);
}

export function PaydayReview({
  envelopes,
  totalIn,
  remainingCash,
  money,
  labels,
}: Props) {
  const payable = envelopes.filter((e) =>
    ["DEBT", "CC_STATEMENT", "FIXED", "GOALS"].includes(e.kind)
  );
  const planned = payable.reduce((s, e) => s + e.amount, 0);
  const actual = payable
    .filter(isSettled)
    .reduce((s, e) => s + e.amount, 0);
  const unpaid = payable
    .filter((e) => !isSettled(e))
    .reduce((s, e) => s + e.amount, 0);
  const savings = envelopes
    .filter((e) => e.kind === "GOALS" && isSettled(e))
    .reduce((s, e) => s + e.amount, 0);
  const variance = actual - planned;
  const cashClaimed = envelopes
    .filter((e) => countsAgainstCashTotal(e.kind))
    .reduce((s, e) => s + e.amount, 0);

  if (payable.length === 0 && totalIn <= 0) {
    return null;
  }

  return (
    <section className="finora-surface space-y-4 p-4 sm:p-5">
      <div>
        <h2 className="font-heading text-lg font-semibold tracking-tight">
          {labels.title}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {labels.description}
        </p>
      </div>

      {payable.length === 0 ? (
        <p className="text-sm text-muted-foreground">{labels.empty}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Metric label={labels.planned} value={money(planned)} />
          <Metric
            label={labels.actual}
            value={money(actual)}
            accent="emerald"
          />
          <Metric
            label={labels.variance}
            value={`${variance > 0 ? "+" : ""}${money(variance)}`}
            accent={variance === 0 ? "neutral" : variance < 0 ? "amber" : "emerald"}
          />
          <Metric label={labels.unpaid} value={money(unpaid)} accent="amber" />
          <Metric
            label={labels.savings}
            value={money(savings)}
            accent="emerald"
          />
          <Metric
            label={labels.remainingCash}
            value={money(Math.max(0, remainingCash))}
          />
        </div>
      )}

      {cashClaimed > 0 && totalIn > 0 ? (
        <p className="text-[11px] text-muted-foreground">
          {money(Math.min(cashClaimed, totalIn))} / {money(totalIn)}
        </p>
      ) : null}
    </section>
  );
}

function Metric({
  label,
  value,
  accent = "neutral",
}: {
  label: string;
  value: string;
  accent?: "neutral" | "emerald" | "amber";
}) {
  const color =
    accent === "emerald"
      ? "text-emerald-600 dark:text-emerald-400"
      : accent === "amber"
        ? "text-amber-700 dark:text-amber-400"
        : "";
  return (
    <div className="rounded-xl border border-border/70 bg-background/40 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={`mt-1 font-mono text-lg font-semibold tabular-nums ${color}`}
      >
        {value}
      </p>
    </div>
  );
}
