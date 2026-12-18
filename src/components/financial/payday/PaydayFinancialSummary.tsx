"use client";

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { AllocationStatus } from "./types";

type Props = {
  totalIn: number;
  allocated: number;
  fundedCash: number;
  remaining: number;
  cashShortfall: number;
  paidAllocated: number;
  usedPct: number;
  status: AllocationStatus;
  money: (n: number) => string;
  labels: {
    totalIn: string;
    allocated: string;
    remaining: string;
    overAllocated: string;
    fullyAllocated: string;
    underAllocated: string;
    insufficientFunds: string;
    paidHint: (amount: string) => string;
  };
};

function statusLabel(
  status: AllocationStatus,
  labels: Props["labels"]
): string {
  switch (status) {
    case "fully_allocated":
      return labels.fullyAllocated;
    case "under_allocated":
      return labels.underAllocated;
    case "over_allocated":
      return labels.overAllocated;
    case "insufficient_funds":
      return labels.insufficientFunds;
  }
}

export function PaydayFinancialSummary({
  totalIn,
  allocated,
  fundedCash,
  remaining,
  cashShortfall,
  paidAllocated,
  usedPct,
  status,
  money,
  labels,
}: Props) {
  const underfunded = cashShortfall > 0;
  const badgeVariant =
    status === "insufficient_funds" || status === "over_allocated"
      ? "destructive"
      : "secondary";

  return (
    <section
      className={cn(
        "finora-surface overflow-hidden p-4 sm:p-5",
        underfunded && "border-destructive/40"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {labels.totalIn}
          </p>
          <p className="font-heading mt-0.5 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
            {money(totalIn)}
          </p>
        </div>
        <Badge variant={badgeVariant} className="shrink-0 text-xs">
          {statusLabel(status, labels)}
        </Badge>
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>
            {labels.allocated}: {money(allocated)}
            {underfunded ? ` · funded ${money(fundedCash)}` : ""}
          </span>
          <span
            className={cn(
              "font-mono font-medium",
              underfunded
                ? "text-red-700 dark:text-red-400"
                : "text-emerald-700 dark:text-emerald-300"
            )}
          >
            {underfunded ? `−${money(cashShortfall)}` : money(remaining)}
          </span>
        </div>
        <Progress value={Math.min(usedPct, 100)} />
        <p className="text-[11px] text-muted-foreground">
          {underfunded
            ? `Shortfall ${money(cashShortfall)} · funded ${money(fundedCash)} / ${money(totalIn)}`
            : `${usedPct}% · ${labels.remaining.toLowerCase()} ${money(remaining)}`}
          {paidAllocated > 0
            ? ` · ${labels.paidHint(money(paidAllocated))}`
            : ""}
        </p>
      </div>
    </section>
  );
}
