"use client";

import { Check, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isPayableEnvelope, kindLabel } from "./steps";
import type { PaydayEnvelope } from "./types";

type Props = {
  env: PaydayEnvelope;
  locked: boolean;
  settling: boolean;
  money: (n: number) => string;
  paidLabel: string;
  editLabel: string;
  settlePayLabel: string;
  settleGoalPayLabel: string;
  onRequestEdit: (env: PaydayEnvelope) => void;
  onRequestSettle: (env: PaydayEnvelope) => void;
};

export function WaterfallItem({
  env,
  locked,
  settling,
  money,
  paidLabel,
  editLabel,
  settlePayLabel,
  settleGoalPayLabel,
  onRequestEdit,
  onRequestSettle,
}: Props) {
  const settled = Boolean(env.paid || env.paymentTransactionId);
  const payable = isPayableEnvelope(env);

  return (
    <div
      className={cn(
        "rounded-xl border border-border/80 bg-background/50 p-3",
        settled && "border-emerald-500/40 bg-emerald-500/5"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{env.label}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <Badge variant="outline" className="h-5 text-[10px]">
              {kindLabel(env.kind)}
            </Badge>
            {settled ? (
              <Badge variant="secondary" className="h-5 text-[10px]">
                {paidLabel}
              </Badge>
            ) : null}
          </div>
          <p className="mt-2 font-mono text-base font-semibold tabular-nums">
            {money(env.amount)}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 touch-manipulation gap-1 px-2.5 text-xs"
            disabled={locked || settled}
            onClick={() => onRequestEdit(env)}
          >
            <Pencil className="size-3.5" />
            {editLabel}
          </Button>
          {payable ? (
            <Button
              type="button"
              variant={settled ? "secondary" : "default"}
              size="sm"
              className="h-8 touch-manipulation gap-1 px-2.5 text-xs"
              disabled={locked || settling || settled}
              onClick={() => onRequestSettle(env)}
            >
              <Check className="size-3.5" />
              {settled
                ? paidLabel
                : env.kind === "GOALS"
                  ? settleGoalPayLabel
                  : settlePayLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
