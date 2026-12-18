"use client";

import { cn } from "@/lib/utils";
import type { AllocationStatus } from "./types";

type Props = {
  cycleLabel: string;
  nextPayday: string;
  totalAvailable: string;
  totalAllocated: string;
  remainingOrShortfall: string;
  status: AllocationStatus;
  labels: {
    nextPayday: string;
    available: string;
    allocated: string;
    remaining: string;
    shortfall: string;
  };
  isShortfall: boolean;
};

export function PaydayMobileOverview({
  cycleLabel,
  nextPayday,
  totalAvailable,
  totalAllocated,
  remainingOrShortfall,
  status,
  labels,
  isShortfall,
}: Props) {
  return (
    <section className="space-y-3 sm:hidden">
      <div className="finora-surface space-y-1 p-4">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {labels.nextPayday}
        </p>
        <p className="font-heading text-base font-semibold tracking-tight">
          {nextPayday}
        </p>
        <p className="text-xs text-muted-foreground">{cycleLabel}</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Kpi
          label={labels.available}
          value={totalAvailable}
        />
        <Kpi
          label={labels.allocated}
          value={totalAllocated}
        />
        <Kpi
          label={isShortfall ? labels.shortfall : labels.remaining}
          value={remainingOrShortfall}
          tone={
            isShortfall || status === "over_allocated"
              ? "danger"
              : status === "fully_allocated"
                ? "ok"
                : "neutral"
          }
        />
      </div>
    </section>
  );
}

function Kpi({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "ok" | "danger";
}) {
  return (
    <div className="finora-surface p-3">
      <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 font-mono text-sm font-semibold tabular-nums leading-tight",
          tone === "ok" && "text-emerald-600 dark:text-emerald-400",
          tone === "danger" && "text-destructive"
        )}
      >
        {value}
      </p>
    </div>
  );
}
