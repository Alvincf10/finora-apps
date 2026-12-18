"use client";

import type { ReactNode } from "react";
import { Check, ChevronDown, Lock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { STEP_ACCENT, STEP_NUM } from "./steps";
import { WaterfallItem } from "./WaterfallItem";
import type { PaydayEnvelope, WaterfallStep } from "./types";

type Props = {
  step: WaterfallStep;
  open: boolean;
  settlingKey: string | null;
  money: (n: number) => string;
  title: string;
  description: string;
  lockedLabel: string;
  emptyLabel: string;
  paidLabel: string;
  editLabel: string;
  settlePayLabel: string;
  settleGoalPayLabel: string;
  remainingHint: string;
  footerHint?: ReactNode;
  addActions?: Array<{
    key: string;
    label: string;
    onClick: () => void;
    disabled?: boolean;
  }>;
  onToggle: () => void;
  onRequestEdit: (env: PaydayEnvelope) => void;
  onRequestSettle: (env: PaydayEnvelope) => void;
};

export function WaterfallGroup({
  step,
  open,
  settlingKey,
  money,
  title,
  description,
  lockedLabel,
  emptyLabel,
  paidLabel,
  editLabel,
  settlePayLabel,
  settleGoalPayLabel,
  remainingHint,
  footerHint,
  addActions,
  onToggle,
  onRequestEdit,
  onRequestSettle,
}: Props) {
  const paidCount = step.items.filter((i) => i.paid).length;
  const allPaid = paidCount === step.items.length && step.items.length > 0;

  return (
    <div
      className={cn(
        "finora-surface relative overflow-hidden border-l-4 transition-opacity",
        STEP_ACCENT[step.id],
        step.locked && "opacity-60"
      )}
    >
      <button
        type="button"
        className="flex w-full items-start gap-3 p-3 text-left touch-manipulation sm:p-4"
        onClick={onToggle}
        aria-expanded={open}
      >
        <span
          className={cn(
            "relative z-10 mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold sm:size-9 sm:text-sm",
            step.locked
              ? "bg-muted text-muted-foreground"
              : step.after < 0
                ? "bg-red-600 text-white"
                : allPaid
                  ? "bg-emerald-600 text-white"
                  : "bg-foreground text-background"
          )}
        >
          {step.locked ? (
            <Lock className="size-3.5" />
          ) : allPaid ? (
            <Check className="size-4" />
          ) : (
            STEP_NUM[step.id]
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold sm:text-base">
                {title}
                <span className="ml-1.5 font-normal text-muted-foreground">
                  ({step.items.length})
                </span>
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                {description}
              </p>
              {footerHint}
            </div>
            <div className="shrink-0 text-right">
              <p className="font-mono text-sm font-semibold tabular-nums sm:text-base">
                {money(step.total)}
              </p>
              <p className="text-[10px] text-muted-foreground sm:text-xs">
                {step.share}% · {remainingHint} {money(step.after)}
              </p>
            </div>
          </div>
          {step.total > 0 ? (
            <div className="mt-2">
              <Progress value={step.share} />
            </div>
          ) : null}
        </div>

        <ChevronDown
          className={cn(
            "mt-1 size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open ? (
        <div className="space-y-2 border-t border-border/60 bg-background/30 px-3 py-3 sm:px-4">
          {step.locked ? (
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              {lockedLabel}
            </p>
          ) : null}

          {step.items.length === 0 ? (
            <p className="px-1 py-2 text-xs text-muted-foreground">{emptyLabel}</p>
          ) : (
            step.items.map((env) => (
              <WaterfallItem
                key={env.key}
                env={env}
                locked={step.locked}
                settling={settlingKey === env.key}
                money={money}
                paidLabel={paidLabel}
                editLabel={editLabel}
                settlePayLabel={settlePayLabel}
                settleGoalPayLabel={settleGoalPayLabel}
                onRequestEdit={onRequestEdit}
                onRequestSettle={onRequestSettle}
              />
            ))
          )}

          {!step.locked && addActions && addActions.length > 0
            ? addActions.map((action) => (
                <Button
                  key={action.key}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full touch-manipulation"
                  disabled={action.disabled}
                  onClick={action.onClick}
                >
                  <Plus className="size-3.5" />
                  {action.label}
                </Button>
              ))
            : null}
        </div>
      ) : null}
    </div>
  );
}
