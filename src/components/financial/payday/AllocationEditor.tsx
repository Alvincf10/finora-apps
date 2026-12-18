"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { CurrencyAmountInput } from "@/components/currency-amount-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fromMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";
import { kindLabel } from "./steps";
import type { PaydayEnvelope } from "./types";

type Props = {
  env: PaydayEnvelope | null;
  currency: Currency;
  money: (n: number) => string;
  labels: {
    title: string;
    description: string;
    currentAmount: string;
    newAmount: string;
    cancel: string;
    apply: string;
    paidLocked: string;
  };
  onOpenChange: (open: boolean) => void;
  onApply: (key: string, major: number) => void;
};

export function AllocationEditor({
  env,
  currency,
  money,
  labels,
  onOpenChange,
  onApply,
}: Props) {
  const settled = Boolean(env?.paid || env?.paymentTransactionId);
  const [major, setMajor] = useState(0);

  useEffect(() => {
    if (!env) return;
    setMajor(fromMinorUnits(env.amount, currency));
  }, [env, currency]);

  return (
    <Dialog
      open={env != null}
      onOpenChange={(open) => {
        if (!open) onOpenChange(false);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>
            {env ? (
              <>
                <span className="font-medium text-foreground">{env.label}</span>
                {" · "}
                {kindLabel(env.kind)}
                <br />
                {settled ? labels.paidLocked : labels.description}
              </>
            ) : (
              labels.description
            )}
          </DialogDescription>
        </DialogHeader>

        {env ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-border/70 bg-background/40 px-3 py-2.5">
              <p className="text-xs text-muted-foreground">
                {labels.currentAmount}
              </p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">
                {money(env.amount)}
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{labels.newAmount}</p>
              <CurrencyAmountInput
                currency={currency}
                value={major}
                onValueChange={(v) => setMajor(Number(v) || 0)}
                disabled={settled}
              />
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {labels.cancel}
          </Button>
          <Button
            type="button"
            disabled={!env || settled || major < 0}
            onClick={() => {
              if (!env) return;
              onApply(env.key, major);
              onOpenChange(false);
            }}
          >
            {labels.apply}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
