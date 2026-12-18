"use client";

import { AllocationDistributionBar } from "./AllocationDistributionBar";
import { STEP_DOT } from "./steps";
import type { WaterfallStep } from "./types";

type Props = {
  title: string;
  steps: WaterfallStep[];
  totalBasis: number;
  money: (n: number) => string;
  stepTitle: (id: WaterfallStep["id"]) => string;
};

export function AllocationSummary({
  title,
  steps,
  totalBasis,
  money,
  stepTitle,
}: Props) {
  const rows = steps.filter((s) => s.total > 0 || s.items.length > 0);

  return (
    <section className="finora-surface space-y-4 p-4 sm:p-5">
      <div>
        <h2 className="font-heading text-lg font-semibold tracking-tight">
          {title}
        </h2>
      </div>

      <AllocationDistributionBar steps={steps} totalBasis={totalBasis} />

      <ul className="space-y-2.5">
        {rows.map((step) => (
          <li
            key={step.id}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`size-2.5 shrink-0 rounded-full ${STEP_DOT[step.id]}`}
              />
              <span className="truncate">
                {stepTitle(step.id)}
                <span className="ml-1.5 text-xs text-muted-foreground">
                  ({step.items.length})
                </span>
              </span>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-mono font-medium tabular-nums">
                {money(step.total)}
              </p>
              <p className="text-[11px] text-muted-foreground">{step.share}%</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
