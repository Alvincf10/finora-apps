"use client";

import { cn } from "@/lib/utils";
import type { WaterfallStep } from "./types";
import { STEP_BAR_COLOR } from "./steps";

type Props = {
  steps: WaterfallStep[];
  totalBasis: number;
};

export function AllocationDistributionBar({ steps, totalBasis }: Props) {
  const visible = steps.filter((s) => s.total > 0);
  if (visible.length === 0 || totalBasis <= 0) {
    return (
      <div className="h-3 w-full overflow-hidden rounded-full bg-muted" />
    );
  }

  const sum = visible.reduce((s, step) => s + step.total, 0);
  const basis = Math.max(totalBasis, sum);

  return (
    <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
      {visible.map((step) => {
        const pct = Math.max(1.5, (step.total / basis) * 100);
        return (
          <div
            key={step.id}
            className={cn("h-full transition-all", STEP_BAR_COLOR[step.id])}
            style={{ width: `${pct}%` }}
            title={`${step.id}: ${step.share}%`}
          />
        );
      })}
    </div>
  );
}
