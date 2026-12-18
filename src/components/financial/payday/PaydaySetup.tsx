"use client";

import Link from "next/link";
import { Wallet } from "lucide-react";
import { CurrencyAmountInput } from "@/components/currency-amount-input";
import { fromMinorUnits, toMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";
import { Button } from "@/components/ui/button";

type Props = {
  currency: Currency;
  paydayDay: number;
  salary: number;
  startingCash: number;
  baseSalary?: number;
  money: (n: number) => string;
  setupTitle: string;
  salaryLabel: string;
  salaryHint: string;
  startingCashLabel: string;
  paydayDayLabel: string;
  paydayDayHint: string;
  editPaydayLabel: string;
  baseSalaryLabel?: string;
  useBaseSalaryLabel?: string;
  onSalaryChange: (minor: number) => void;
  onStartingCashChange: (minor: number) => void;
  onUseBaseSalary?: () => void;
};

export function PaydaySetup({
  currency,
  paydayDay,
  salary,
  startingCash,
  baseSalary,
  money,
  setupTitle,
  salaryLabel,
  salaryHint,
  startingCashLabel,
  paydayDayLabel,
  paydayDayHint,
  editPaydayLabel,
  baseSalaryLabel,
  useBaseSalaryLabel,
  onSalaryChange,
  onStartingCashChange,
  onUseBaseSalary,
}: Props) {
  return (
    <section className="finora-surface space-y-4 p-4 sm:p-5">
      <div>
        <h2 className="font-heading text-lg font-semibold tracking-tight">
          {setupTitle}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{salaryHint}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-2 rounded-xl border border-border/70 bg-background/40 p-3">
          <p className="text-xs font-medium text-muted-foreground">
            {paydayDayLabel}
          </p>
          <p className="font-heading text-2xl font-semibold tabular-nums">
            {paydayDay}
          </p>
          <p className="text-[11px] text-muted-foreground">{paydayDayHint}</p>
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full text-xs"
            render={<Link href="/settings/pay-period" />}
          >
            {editPaydayLabel}
          </Button>
        </div>

        <div className="space-y-2 rounded-xl border border-border/70 bg-background/40 p-3 sm:col-span-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Wallet className="size-3.5" />
            {salaryLabel}
          </p>
          <p className="font-mono text-xl font-semibold tabular-nums">
            {money(salary)}
          </p>
          <CurrencyAmountInput
            currency={currency}
            value={fromMinorUnits(salary, currency)}
            onValueChange={(v) =>
              onSalaryChange(toMinorUnits(Number(v) || 0, currency))
            }
          />
          {baseSalary != null && baseSalary > 0 && baseSalaryLabel ? (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span>{baseSalaryLabel}</span>
              {salary !== baseSalary && onUseBaseSalary && useBaseSalaryLabel ? (
                <button
                  type="button"
                  className="font-medium text-primary underline-offset-2 hover:underline"
                  onClick={onUseBaseSalary}
                >
                  {useBaseSalaryLabel}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-2 rounded-xl border border-border/70 bg-background/40 p-3">
          <p className="text-xs font-medium text-muted-foreground">
            {startingCashLabel}
          </p>
          <p className="font-mono text-xl font-semibold tabular-nums">
            {money(startingCash)}
          </p>
          <CurrencyAmountInput
            currency={currency}
            value={fromMinorUnits(startingCash, currency)}
            onValueChange={(v) =>
              onStartingCashChange(toMinorUnits(Number(v) || 0, currency))
            }
          />
        </div>
      </div>
    </section>
  );
}
