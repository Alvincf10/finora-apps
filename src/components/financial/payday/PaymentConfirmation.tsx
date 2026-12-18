"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Currency } from "@/types";
import type { FundingAccount, PaydayEnvelope } from "./types";
import { useIsMobile } from "./use-is-mobile";

type Labels = {
  settleConfirmTitle: string;
  settleGoalConfirmTitle: string;
  settleConfirm: string;
  settleGoalConfirm: string;
  settleSelectAccount: string;
  settleSelectAccountPlaceholder: string;
  amountLabel: string;
  availableBalance: string;
  balanceAfter: string;
  insufficientHint: string;
  cancel: string;
  saving: string;
  settleConfirmAction: string;
};

type Props = {
  confirmEnv: PaydayEnvelope | null;
  settlingKey: string | null;
  settleAccountId: string;
  fundingAccounts: FundingAccount[];
  currency: Currency;
  intlLocale: string;
  money: (n: number) => string;
  labels: Labels;
  onOpenChange: (open: boolean) => void;
  onAccountChange: (id: string) => void;
  onConfirm: () => void;
};

export function PaymentConfirmation({
  confirmEnv,
  settlingKey,
  settleAccountId,
  fundingAccounts,
  currency,
  intlLocale,
  money,
  labels,
  onOpenChange,
  onAccountChange,
  onConfirm,
}: Props) {
  const isMobile = useIsMobile();
  const open = confirmEnv != null;
  const eligible = fundingAccounts.filter((a) => a.currency === currency);
  const selected = eligible.find((a) => a._id === settleAccountId);
  const balance = selected?.currentBalance ?? 0;
  const amount = confirmEnv?.amount ?? 0;
  const after = balance - amount;
  const insufficient = Boolean(selected && after < 0);
  const isGoal = confirmEnv?.kind === "GOALS";
  const title = isGoal
    ? labels.settleGoalConfirmTitle
    : labels.settleConfirmTitle;
  const description = isGoal
    ? labels.settleGoalConfirm
    : labels.settleConfirm;

  const body = (
    <PaymentBody
      confirmEnv={confirmEnv}
      settlingKey={settlingKey}
      settleAccountId={settleAccountId}
      eligible={eligible}
      selected={selected}
      balance={balance}
      amount={amount}
      after={after}
      insufficient={insufficient}
      currency={currency}
      intlLocale={intlLocale}
      money={money}
      labels={labels}
      description={description}
      onAccountChange={onAccountChange}
    />
  );

  const actions = (
    <PaymentActions
      confirmEnv={confirmEnv}
      settlingKey={settlingKey}
      settleAccountId={settleAccountId}
      insufficient={insufficient}
      labels={labels}
      onCancel={() => onOpenChange(false)}
      onConfirm={onConfirm}
    />
  );

  function handleOpenChange(next: boolean) {
    if (!next && settlingKey == null) onOpenChange(false);
  }

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent
          side="bottom"
          showCloseButton={settlingKey == null}
          className="max-h-[90vh] gap-0 rounded-t-[1.5rem] pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="border-b border-border/60 pb-3">
            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-muted-foreground/30" />
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription className="sr-only">{description}</SheetDescription>
          </SheetHeader>
          <div className="overflow-y-auto px-4 py-3">{body}</div>
          <SheetFooter className="border-t border-border/60 pt-3">
            {actions}
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent showCloseButton={settlingKey == null}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {body}
        <DialogFooter>{actions}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PaymentBody({
  confirmEnv,
  settlingKey,
  settleAccountId,
  eligible,
  selected,
  balance,
  amount,
  after,
  insufficient,
  currency,
  intlLocale,
  money,
  labels,
  description,
  onAccountChange,
}: {
  confirmEnv: PaydayEnvelope | null;
  settlingKey: string | null;
  settleAccountId: string;
  eligible: FundingAccount[];
  selected?: FundingAccount;
  balance: number;
  amount: number;
  after: number;
  insufficient: boolean;
  currency: Currency;
  intlLocale: string;
  money: (n: number) => string;
  labels: Labels;
  description: string;
  onAccountChange: (id: string) => void;
}) {
  if (!confirmEnv) return null;

  return (
    <div className="space-y-3">
      <div>
        <p className="font-medium text-foreground">{confirmEnv.label}</p>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <PreviewTile label={labels.amountLabel} value={money(amount)} />
        <PreviewTile
          label={labels.availableBalance}
          value={selected ? money(balance) : "—"}
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">
          {labels.settleSelectAccount}
        </label>
        <select
          value={settleAccountId}
          onChange={(e) => onAccountChange(e.target.value)}
          disabled={settlingKey != null}
          className="flex h-11 w-full rounded-md border px-3 text-sm touch-manipulation sm:h-10"
          required
        >
          <option value="" disabled>
            {labels.settleSelectAccountPlaceholder}
          </option>
          {eligible.map((a) => (
            <option key={a._id} value={a._id}>
              {a.name} ·{" "}
              {formatMoney(a.currentBalance, a.currency, intlLocale)}
            </option>
          ))}
        </select>
      </div>

      {selected ? (
        <div
          className={cn(
            "rounded-xl border px-3 py-2.5 text-sm",
            insufficient
              ? "border-destructive/40 bg-destructive/5"
              : "border-border/70 bg-background/40"
          )}
        >
          <p className="text-xs text-muted-foreground">{labels.balanceAfter}</p>
          <p
            className={cn(
              "mt-0.5 font-mono text-lg font-semibold tabular-nums",
              insufficient && "text-destructive"
            )}
          >
            {money(after)}
          </p>
          {insufficient ? (
            <p className="mt-1 text-xs text-destructive">
              {labels.insufficientHint}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PaymentActions({
  confirmEnv,
  settlingKey,
  settleAccountId,
  insufficient,
  labels,
  onCancel,
  onConfirm,
}: {
  confirmEnv: PaydayEnvelope | null;
  settlingKey: string | null;
  settleAccountId: string;
  insufficient: boolean;
  labels: Labels;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button
        type="button"
        variant="outline"
        className="h-11 touch-manipulation sm:h-9"
        disabled={settlingKey != null}
        onClick={onCancel}
      >
        {labels.cancel}
      </Button>
      <Button
        type="button"
        className="h-11 touch-manipulation sm:h-9"
        disabled={
          confirmEnv == null ||
          settlingKey != null ||
          !settleAccountId ||
          insufficient
        }
        onClick={onConfirm}
      >
        <Check className="size-3.5" />
        {settlingKey != null ? labels.saving : labels.settleConfirmAction}
      </Button>
    </div>
  );
}

function PreviewTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border/70 bg-background/40 px-3 py-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-mono text-base font-semibold tabular-nums">
        {value}
      </p>
    </div>
  );
}
