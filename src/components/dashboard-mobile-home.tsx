"use client";

import Link from "next/link";
import {
  MobileHero,
  MobileListRow,
  MobileSection,
  MobileTile,
  MobileTileHint,
  MobileTileLabel,
  MobileTileValue,
} from "@/components/mobile-ui";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { Currency } from "@/types";

type MoneyFn = (amount: number, currency?: Currency) => string;

type ActionItem = {
  id: string;
  priority: string;
  title: string;
  message: string;
  href?: string;
  source: string;
};

type DebtItem = {
  debtId: string;
  name: string;
  currency: Currency;
  remainingDue: number;
  dueDate?: string;
  paidAmount: number;
  monthlyPayment?: number | null;
  dueAmount?: number;
  isInstallment?: boolean;
  obligationType?: string;
};

type TxItem = {
  _id: string;
  type: string;
  amount: number;
  currency: Currency;
  description?: string;
  date: string;
  categoryId?: { name?: string };
  accountId?: { name?: string };
};

type GoalItem = {
  name: string;
  currentAmount: number;
  targetAmount: number;
  currency: Currency;
};

export function DashboardMobileHome({
  netWorth,
  liquidAssets,
  currency,
  cycleLabel,
  netCashFlow,
  forecastEnding,
  forecastDays,
  forecastShortfall,
  paydayRemaining,
  paydayCurrency,
  actionsCount,
  actionsCritical,
  topActions,
  debtItems,
  debtRemaining,
  debtCurrency,
  recentTransactions,
  goals,
  money,
  locale,
  labels,
}: {
  netWorth: number;
  liquidAssets: number;
  currency: Currency;
  cycleLabel: string;
  netCashFlow: number;
  forecastEnding: number | null;
  forecastDays: number | null;
  forecastShortfall: number;
  paydayRemaining: number | null;
  paydayCurrency: Currency;
  actionsCount: number;
  actionsCritical: number;
  topActions: ActionItem[];
  debtItems: DebtItem[];
  debtRemaining: number;
  debtCurrency: Currency;
  recentTransactions: TxItem[];
  goals: GoalItem[];
  money: MoneyFn;
  locale: string;
  labels: {
    netWorth: string;
    liquid: string;
    cycle: string;
    cashFlow: string;
    forecast: string;
    noShortfall: string;
    shortfallRisks: string;
    paydayLeft: string;
    openPayday: string;
    actions: string;
    actionsEmpty: string;
    seeAll: string;
    dueSoon: string;
    manageDebts: string;
    recent: string;
    allTx: string;
    goals: string;
    manageGoals: string;
    noGoals: string;
  };
}) {
  return (
    <div className="space-y-5 md:hidden">
      <MobileHero>
        <p className="text-xs font-medium text-on-surface-variant">
          {cycleLabel}
        </p>
        <div>
          <p className="text-sm text-on-surface-variant">{labels.netWorth}</p>
          <p className="mt-1 font-heading text-[2rem] font-semibold tracking-tight text-foreground">
            {money(netWorth, currency)}
          </p>
        </div>
        <p className="text-sm text-on-surface-variant">
          {labels.liquid}{" "}
          <span className="font-medium text-foreground">
            {money(liquidAssets, currency)}
          </span>
        </p>
      </MobileHero>

      <div className="grid grid-cols-2 gap-2.5">
        <MobileTile tone="mint" href="/reports">
          <MobileTileLabel>{labels.cashFlow}</MobileTileLabel>
          <MobileTileValue
            className={cn(
              netCashFlow >= 0
                ? "text-emerald-800 dark:text-emerald-300"
                : "text-rose-700 dark:text-rose-400"
            )}
          >
            {money(netCashFlow, currency)}
          </MobileTileValue>
        </MobileTile>

        <MobileTile tone="sky" href="/insights">
          <MobileTileLabel>
            {forecastDays != null
              ? labels.forecast.replace("{days}", String(forecastDays))
              : labels.forecast.replace("{days}", "—")}
          </MobileTileLabel>
          <MobileTileValue
            className={cn(
              forecastEnding != null && forecastEnding < 0
                ? "text-rose-700 dark:text-rose-400"
                : undefined
            )}
          >
            {forecastEnding != null ? money(forecastEnding, currency) : "—"}
          </MobileTileValue>
          <MobileTileHint>
            {forecastShortfall > 0
              ? labels.shortfallRisks.replace(
                  "{count}",
                  String(forecastShortfall)
                )
              : labels.noShortfall}
          </MobileTileHint>
        </MobileTile>

        <MobileTile tone="sand" href="/payday">
          <MobileTileLabel>{labels.paydayLeft}</MobileTileLabel>
          <MobileTileValue>
            {paydayRemaining != null
              ? money(paydayRemaining, paydayCurrency)
              : "—"}
          </MobileTileValue>
          <MobileTileHint>{labels.openPayday}</MobileTileHint>
        </MobileTile>

        <MobileTile
          tone={actionsCritical > 0 ? "rose" : "default"}
          href="/alerts"
        >
          <MobileTileLabel>{labels.actions}</MobileTileLabel>
          <MobileTileValue>{String(actionsCount)}</MobileTileValue>
          <MobileTileHint>
            {topActions[0]?.title ?? labels.actionsEmpty}
          </MobileTileHint>
        </MobileTile>
      </div>

      {debtItems.length > 0 ? (
        <MobileSection
          label={labels.dueSoon}
          action={
            <Link
              href="/debts"
              className="text-xs font-semibold text-primary touch-manipulation"
            >
              {labels.manageDebts}
            </Link>
          }
        >
          <div className="space-y-2">
            {debtItems.slice(0, 4).map((d) => {
              const dueShort = d.dueDate
                ? new Date(d.dueDate).toLocaleDateString(locale, {
                    day: "numeric",
                    month: "short",
                  })
                : "";
              return (
                <MobileListRow
                  key={d.debtId}
                  title={d.name}
                  subtitle={dueShort}
                  trailing={
                    <span className="font-mono text-rose-700 dark:text-rose-400">
                      {money(d.remainingDue, d.currency)}
                    </span>
                  }
                  href="/debts"
                />
              );
            })}
            <div className="flex items-center justify-between px-1 pt-1 text-sm">
              <span className="text-on-surface-variant">{labels.dueSoon}</span>
              <span className="font-mono font-semibold text-rose-700 dark:text-rose-400">
                {money(debtRemaining, debtCurrency)}
              </span>
            </div>
          </div>
        </MobileSection>
      ) : null}

      {recentTransactions.length > 0 ? (
        <MobileSection
          label={labels.recent}
          action={
            <Link
              href="/transactions"
              className="text-xs font-semibold text-primary touch-manipulation"
            >
              {labels.allTx}
            </Link>
          }
        >
          <div className="space-y-2">
            {recentTransactions.slice(0, 5).map((tx) => (
              <MobileListRow
                key={tx._id}
                title={tx.description || tx.categoryId?.name || tx.type}
                subtitle={
                  tx.accountId?.name
                    ? `${tx.accountId.name} · ${new Date(tx.date).toLocaleDateString(locale, {
                        day: "numeric",
                        month: "short",
                      })}`
                    : new Date(tx.date).toLocaleDateString(locale, {
                        day: "numeric",
                        month: "short",
                      })
                }
                trailing={
                  <span
                    className={cn(
                      "font-mono",
                      tx.type === "EXPENSE" || tx.type === "TRANSFER"
                        ? "text-rose-700 dark:text-rose-400"
                        : "text-emerald-800 dark:text-emerald-300"
                    )}
                  >
                    {tx.type === "EXPENSE" || tx.type === "TRANSFER" ? "-" : "+"}
                    {money(tx.amount, tx.currency)}
                  </span>
                }
                href="/transactions"
              />
            ))}
          </div>
        </MobileSection>
      ) : null}

      <MobileSection
        label={labels.goals}
        action={
          <Link
            href="/goals"
            className="text-xs font-semibold text-primary touch-manipulation"
          >
            {labels.manageGoals}
          </Link>
        }
      >
        {goals.length === 0 ? (
          <MobileTile>
            <MobileTileHint>{labels.noGoals}</MobileTileHint>
          </MobileTile>
        ) : (
          <div className="space-y-2">
            {goals.slice(0, 3).map((g) => {
              const pct = Math.min(
                (g.currentAmount / Math.max(g.targetAmount, 1)) * 100,
                100
              );
              return (
                <MobileTile key={g.name} href="/goals">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium">{g.name}</p>
                    <p className="shrink-0 text-xs text-on-surface-variant">
                      {Math.round(pct)}%
                    </p>
                  </div>
                  <Progress value={pct} className="mt-2 h-1.5" />
                  <MobileTileHint>
                    {money(g.currentAmount, g.currency)} /{" "}
                    {money(g.targetAmount, g.currency)}
                  </MobileTileHint>
                </MobileTile>
              );
            })}
          </div>
        )}
      </MobileSection>
    </div>
  );
}
