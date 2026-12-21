"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Coins,
  Plus,
  Sparkles,
  Wallet,
} from "lucide-react";
import { api, peekApiCache } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/money";
import {
  budgetStatusKind,
  resolveBudgetCategoryVisual,
} from "@/lib/budget-category-ui";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CurrencyAmountInput } from "@/components/currency-amount-input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { BudgetSpendBars } from "@/components/charts/budget-spend-bars";
import { cn } from "@/lib/utils";

type BudgetRow = {
  id: string;
  categoryId: string;
  categoryName: string;
  budgetAmount: number;
  actualAmount: number;
  remainingAmount: number;
  utilizationPercentage: number;
  currency: Currency;
  overBudget: boolean;
  warnBudget: boolean;
};

type DailySpend = { date: string; label: string; amount: number };

type Category = { _id: string; name: string; type: string };

type BudgetResponse = {
  items: BudgetRow[];
  weekKey: string;
  label: string;
  offset: number;
  currency?: Currency;
  dailySpend?: DailySpend[];
  totals?: { budget: number; spent: number; remaining: number };
};

type SyncResponse = {
  applied: Array<{
    categoryId: string;
    categoryName: string;
    weeklyAmount: number;
    currency: Currency;
  }>;
  weekKey: string;
  weekLabel: string;
  targetOffset: number;
};

type FilterTab = "all" | "near" | "over";

export default function BudgetPage() {
  const { t, intlLocale } = useI18n();
  const [budgetBoot] = useState(() =>
    peekApiCache<BudgetResponse>("/api/weekly-budgets?offset=0")
  );
  const [rows, setRows] = useState<BudgetRow[]>(() => budgetBoot?.items ?? []);
  const [categories, setCategories] = useState<Category[]>(() =>
    (peekApiCache<Category[]>("/api/categories") ?? []).filter(
      (c) => c.type === "EXPENSE"
    )
  );
  const [dailySpend, setDailySpend] = useState<DailySpend[]>(
    () => budgetBoot?.dailySpend ?? []
  );
  const [totals, setTotals] = useState(() => {
    if (budgetBoot?.totals) return budgetBoot.totals;
    const items = budgetBoot?.items ?? [];
    const budget = items.reduce((sum, row) => sum + row.budgetAmount, 0);
    const spent = items.reduce((sum, row) => sum + row.actualAmount, 0);
    return { budget, spent, remaining: budget - spent };
  });
  const [currency, setCurrency] = useState<Currency>(
    () => budgetBoot?.currency ?? "IDR"
  );
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BudgetRow | null>(null);
  const [offset, setOffset] = useState(0);
  const [weekLabel, setWeekLabel] = useState<string | null>(
    () => budgetBoot?.label ?? null
  );
  const [weekKey, setWeekKey] = useState<string | null>(
    () => budgetBoot?.weekKey ?? null
  );
  const [formCurrency, setFormCurrency] = useState<Currency>("IDR");
  const { pending: creating, begin: beginCreate, end: endCreate } =
    useSubmitLock();
  const { pending: savingEdit, begin: beginEdit, end: endEdit } =
    useSubmitLock();
  const { pending: deleting, begin: beginDelete, end: endDelete } =
    useSubmitLock();
  const { pending: syncing, begin: beginSync, end: endSync } = useSubmitLock();
  const [filter, setFilter] = useState<FilterTab>("all");

  async function load(options?: { autoSyncMissing?: boolean }) {
    const [budget, cats] = await Promise.all([
      api<BudgetResponse>(`/api/weekly-budgets?offset=${offset}`),
      api<Category[]>("/api/categories"),
    ]);
    setWeekLabel(budget.label);
    setWeekKey(budget.weekKey);
    setCategories(cats.filter((c) => c.type === "EXPENSE"));
    setCurrency(budget.currency ?? "IDR");
    setDailySpend(budget.dailySpend ?? []);

    if (options?.autoSyncMissing && offset === 0 && budget.items.length === 0) {
      try {
        const synced = await api<SyncResponse>("/api/budgets/sync-from-weekly", {
          method: "POST",
          body: JSON.stringify({ offset: -1, onlyMissing: true }),
        });
        if (synced.applied.length > 0 && synced.targetOffset === 0) {
          toast.success(
            t("budget.syncedFromWeekly", {
              count: String(synced.applied.length),
            })
          );
          const refreshed = await api<BudgetResponse>(
            `/api/weekly-budgets?offset=0`
          );
          applyBudgetPayload(refreshed);
          return;
        }
      } catch {
        // Keep empty state if sync fails.
      }
    }

    applyBudgetPayload(budget);
  }

  function applyBudgetPayload(budget: BudgetResponse) {
    setRows(budget.items);
    setWeekLabel(budget.label);
    setWeekKey(budget.weekKey);
    setCurrency(budget.currency ?? "IDR");
    setDailySpend(budget.dailySpend ?? []);
    if (budget.totals) {
      setTotals(budget.totals);
    } else {
      const b = budget.items.reduce((s, r) => s + r.budgetAmount, 0);
      const s = budget.items.reduce((s, r) => s + r.actualAmount, 0);
      setTotals({ budget: b, spent: s, remaining: b - s });
    }
  }

  useEffect(() => {
    load({ autoSyncMissing: true }).catch((e) => toast.error(e.message));
  }, [offset]);

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    const form = new FormData(e.currentTarget);
    const cur = String(form.get("currency")) as Currency;
    if (!beginCreate()) return;
    try {
      await api("/api/weekly-budgets", {
        method: "POST",
        body: JSON.stringify({
          offset,
          weekKey,
          categoryId: form.get("categoryId"),
          amount: toMinorUnits(Number(form.get("amount")), cur),
          currency: cur,
        }),
      });
      toast.success(t("budget.saved"));
      setOpen(false);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endCreate();
    }
  }

  async function onEdit(e: React.FormEvent<HTMLFormElement>, row: BudgetRow) {
    e.preventDefault();
    if (savingEdit) return;
    const form = new FormData(e.currentTarget);
    const cur = String(form.get("currency") ?? row.currency) as Currency;
    if (!beginEdit()) return;
    try {
      await api(`/api/weekly-budgets/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          categoryId: String(form.get("categoryId") || row.categoryId),
          amount: toMinorUnits(Number(form.get("amount")), cur),
          currency: cur,
        }),
      });
      toast.success(t("budget.updated"));
      setEditOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endEdit();
    }
  }

  async function onDelete() {
    if (!deleteTarget || deleting) return;
    if (!beginDelete()) return;
    try {
      await api(`/api/weekly-budgets/${deleteTarget.id}`, { method: "DELETE" });
      toast.success(t("budget.deleted"));
      setDeleteTarget(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endDelete();
    }
  }

  async function syncFromWeekly() {
    if (syncing) return;
    if (!beginSync()) return;
    try {
      const adviceOffset = offset === 0 ? -1 : offset - 1;
      const result = await api<SyncResponse>("/api/budgets/sync-from-weekly", {
        method: "POST",
        body: JSON.stringify({ offset: adviceOffset }),
      });
      toast.success(
        t("budget.syncedFromWeekly", {
          count: String(result.applied.length),
        })
      );
      if (result.targetOffset !== offset) {
        setOffset(result.targetOffset);
      } else {
        await load();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endSync();
    }
  }

  const spentPct =
    totals.budget > 0
      ? Math.round((totals.spent / totals.budget) * 1000) / 10
      : 0;
  const remainPct =
    totals.budget > 0
      ? Math.round((Math.max(0, totals.remaining) / totals.budget) * 1000) / 10
      : 0;

  const nearCount = rows.filter((r) => r.warnBudget).length;
  const overCount = rows.filter((r) => r.overBudget).length;
  const healthyCount = rows.filter(
    (r) => !r.warnBudget && !r.overBudget
  ).length;

  const filteredRows = useMemo(() => {
    if (filter === "near") return rows.filter((r) => r.warnBudget);
    if (filter === "over") return rows.filter((r) => r.overBudget);
    return rows;
  }, [rows, filter]);

  const topSpender = useMemo(() => {
    if (rows.length === 0) return null;
    return [...rows].sort((a, b) => b.actualAmount - a.actualAmount)[0];
  }, [rows]);

  const chartData = dailySpend.map((d) => ({
    label: d.label,
    amount: d.amount,
  }));

  function money(amount: number, cur: Currency = currency) {
    return formatMoney(amount, cur, intlLocale);
  }

  return (
    <div className="space-y-5 pb-8 md:space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            {t("budget.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("budget.subtitle")}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end">
          <div className="flex flex-1 items-center gap-1 rounded-full border border-border bg-card p-1.5 md:flex-none">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 rounded-full"
              disabled={offset <= -52}
              onClick={() => setOffset((o) => o - 1)}
              aria-label={t("budget.prevWeek")}
            >
              <ArrowLeft className="size-4" />
            </Button>
            <span className="min-w-[9.5rem] text-center text-sm font-medium tabular-nums">
              {weekLabel ?? "…"}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 rounded-full"
              disabled={offset >= 1}
              onClick={() => setOffset((o) => Math.min(1, o + 1))}
              aria-label={t("budget.nextWeek")}
            >
              <ArrowRight className="size-4" />
            </Button>
          </div>
          <Button
            type="button"
            variant="outline"
            className="hidden rounded-full sm:inline-flex"
            disabled={syncing}
            onClick={() => void syncFromWeekly()}
          >
            {syncing ? t("budget.syncing") : t("budget.syncFromWeekly")}
          </Button>
          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (v) setFormCurrency("IDR");
            }}
          >
            <DialogTrigger
              render={
                <Button className="rounded-full gap-1.5 touch-manipulation" />
              }
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">{t("budget.setBudget")}</span>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {t("budget.forWeek", { label: weekLabel ?? "—" })}
                </DialogTitle>
              </DialogHeader>
              <form className="space-y-3" onSubmit={onCreate}>
                <div className="space-y-2">
                  <Label>{t("common.category")}</Label>
                  <select
                    name="categoryId"
                    className="flex h-9 w-full rounded-md border px-3 text-sm"
                    required
                  >
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>{t("common.amount")}</Label>
                    <CurrencyAmountInput
                      name="amount"
                      currency={formCurrency}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("common.currency")}</Label>
                    <select
                      name="currency"
                      className="flex h-9 w-full rounded-md border px-3 text-sm"
                      value={formCurrency}
                      onChange={(e) =>
                        setFormCurrency(e.target.value as Currency)
                      }
                    >
                      <option value="IDR">IDR</option>
                      <option value="EUR">EUR</option>
                    </select>
                  </div>
                </div>
                <Button
                  type="submit"
                  className="w-full rounded-full"
                  disabled={creating}
                >
                  {creating ? t("common.saving") : t("common.save")}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 md:gap-4">
        <div className="finora-surface p-3 sm:p-4">
          <div className="mb-2 flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl bg-primary/15 text-primary sm:size-9">
              <Wallet className="size-4" />
            </span>
            <p className="text-[11px] text-muted-foreground sm:text-xs">
              {t("budget.kpiTotal")}
            </p>
          </div>
          <p className="text-sm font-semibold tabular-money tracking-tight sm:text-xl md:text-2xl">
            {money(totals.budget)}
          </p>
        </div>
        <div className="finora-surface p-3 sm:p-4">
          <div className="mb-2 flex items-center justify-between gap-1">
            <span className="flex size-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 sm:size-9">
              <BarChart3 className="size-4" />
            </span>
            {totals.budget > 0 ? (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground sm:text-xs">
                {spentPct}%
              </span>
            ) : null}
          </div>
          <p className="text-[11px] text-muted-foreground sm:text-xs">
            {t("budget.kpiSpent")}
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-money tracking-tight sm:text-xl md:text-2xl">
            {money(totals.spent)}
          </p>
        </div>
        <div className="finora-surface border-primary/30 bg-primary/10 p-3 sm:p-4">
          <div className="mb-2 flex items-center justify-between gap-1">
            <span className="flex size-8 items-center justify-center rounded-xl bg-primary/20 text-primary sm:size-9">
              <Coins className="size-4" />
            </span>
            {totals.budget > 0 ? (
              <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-medium tabular-nums text-primary sm:text-xs">
                {remainPct}%
              </span>
            ) : null}
          </div>
          <p className="text-[11px] text-muted-foreground sm:text-xs">
            {t("budget.kpiRemaining")}
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-money tracking-tight text-primary sm:text-xl md:text-2xl">
            {money(Math.max(0, totals.remaining))}
          </p>
        </div>
      </div>

      {/* Trend + Insights */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="finora-surface p-4 lg:col-span-3 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-semibold md:text-lg">
              {t("budget.trendTitle")}
            </h2>
            <span className="text-xs text-muted-foreground">
              {t("budget.trendHint")}
            </span>
          </div>
          <div className="h-[200px] md:h-[240px]">
            <BudgetSpendBars
              data={chartData}
              currency={currency}
              locale={intlLocale}
            />
          </div>
        </section>

        <section className="finora-surface p-4 lg:col-span-2 sm:p-5">
          <h2 className="mb-3 font-heading text-base font-semibold md:text-lg">
            {t("budget.insightsTitle")}
          </h2>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("budget.empty")}</p>
          ) : (
            <ul className="space-y-3 text-sm">
              <li className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>
                  {t("budget.insightHealthy", { count: String(healthyCount) })}
                </span>
              </li>
              {nearCount > 0 ? (
                <li className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-warning" />
                  <span>
                    {t("budget.insightNear", { count: String(nearCount) })}
                  </span>
                </li>
              ) : null}
              {overCount > 0 ? (
                <li className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-destructive" />
                  <span>
                    {t("budget.insightOver", { count: String(overCount) })}
                  </span>
                </li>
              ) : null}
              {topSpender ? (
                <li className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span>
                    {t("budget.insightTop", {
                      name: topSpender.categoryName,
                      amount: money(
                        topSpender.actualAmount,
                        topSpender.currency
                      ),
                    })}
                  </span>
                </li>
              ) : null}
              <li className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>
                  {t("budget.insightLeft", {
                    amount: money(Math.max(0, totals.remaining)),
                  })}
                </span>
              </li>
            </ul>
          )}
        </section>
      </div>

      {/* Category budgets */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-base font-semibold md:text-lg">
            {t("budget.categoriesTitle")}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                {
                  id: "all" as const,
                  label: t("budget.filterAll", { count: String(rows.length) }),
                },
                {
                  id: "near" as const,
                  label: t("budget.filterNear", { count: String(nearCount) }),
                },
                {
                  id: "over" as const,
                  label: t("budget.filterOver", { count: String(overCount) }),
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-medium transition-colors touch-manipulation",
                  filter === tab.id
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="finora-surface flex min-h-28 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
            {rows.length === 0 ? t("budget.empty") : t("budget.filterEmpty")}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-2">
            {filteredRows.map((row) => {
              const visual = resolveBudgetCategoryVisual(row.categoryName);
              const Icon = visual.icon;
              const status = budgetStatusKind(row);
              const pctLabel =
                Number.isInteger(row.utilizationPercentage)
                  ? `${row.utilizationPercentage}%`
                  : `${row.utilizationPercentage}%`;

              return (
                <div
                  key={row.id}
                  className={cn(
                    "finora-surface flex flex-col gap-3 p-4 sm:p-5",
                    status === "overflow" && "border-destructive/40",
                    status === "warning" && "border-warning/40"
                  )}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "flex size-11 shrink-0 items-center justify-center rounded-2xl",
                        visual.bg,
                        visual.fg
                      )}
                    >
                      <Icon className="size-5" strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-semibold">
                          {row.categoryName}
                        </p>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                            status === "overflow" &&
                              "bg-destructive/15 text-destructive",
                            status === "warning" &&
                              "bg-warning/15 text-warning",
                            status === "healthy" &&
                              "bg-muted text-muted-foreground",
                            status === "exhausted" &&
                              "bg-destructive/15 text-destructive"
                          )}
                        >
                          {pctLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm tabular-nums text-muted-foreground">
                        {money(row.actualAmount, row.currency)} /{" "}
                        {money(row.budgetAmount, row.currency)}
                      </p>
                    </div>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        status === "overflow" || status === "exhausted"
                          ? "bg-destructive"
                          : status === "warning"
                            ? "bg-warning"
                            : visual.bar
                      )}
                      style={{
                        width: `${Math.min(row.utilizationPercentage, 100)}%`,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {t("budget.left")}:{" "}
                      <span className="font-medium tabular-nums text-foreground">
                        {money(row.remainingAmount, row.currency)}
                      </span>
                    </span>
                    {row.overBudget ? (
                      <span className="text-destructive">
                        {t("budget.overBudget")}
                      </span>
                    ) : row.warnBudget ? (
                      <span className="text-warning">
                        {t("budget.warnBudgetShort")}
                      </span>
                    ) : (
                      <span className="text-primary">
                        {t("budget.statusHealthy")}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Dialog
                      open={editOpen === row.id}
                      onOpenChange={(v) => setEditOpen(v ? row.id : null)}
                    >
                      <DialogTrigger
                        render={
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 rounded-full touch-manipulation"
                          />
                        }
                      >
                        {t("common.edit")}
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>
                            {t("budget.editTitle", {
                              name: row.categoryName,
                            })}
                          </DialogTitle>
                        </DialogHeader>
                        <form
                          className="space-y-3"
                          onSubmit={(e) => onEdit(e, row)}
                        >
                          <div className="space-y-2">
                            <Label>{t("common.category")}</Label>
                            <select
                              name="categoryId"
                              className="flex h-9 w-full rounded-md border px-3 text-sm"
                              defaultValue={row.categoryId}
                              required
                            >
                              {categories.map((c) => (
                                <option key={c._id} value={c._id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-2">
                              <Label>{t("common.amount")}</Label>
                              <CurrencyAmountInput
                                name="amount"
                                currency={row.currency}
                                defaultValue={fromMinorUnits(
                                  row.budgetAmount,
                                  row.currency
                                )}
                                required
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>{t("common.currency")}</Label>
                              <select
                                name="currency"
                                className="flex h-9 w-full rounded-md border px-3 text-sm"
                                defaultValue={row.currency}
                              >
                                <option value="IDR">IDR</option>
                                <option value="EUR">EUR</option>
                              </select>
                            </div>
                          </div>
                          <Button
                            type="submit"
                            className="w-full rounded-full"
                            disabled={savingEdit}
                          >
                            {savingEdit ? t("common.saving") : t("common.save")}
                          </Button>
                        </form>
                      </DialogContent>
                    </Dialog>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1 rounded-full text-destructive touch-manipulation"
                      onClick={() => setDeleteTarget(row)}
                    >
                      {t("common.delete")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Optimization CTA */}
      <div className="finora-surface flex flex-col gap-3 border-primary/35 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/20 text-primary">
            <Sparkles className="size-5" />
          </span>
          <div>
            <p className="font-semibold">{t("budget.optimizeTitle")}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {t("budget.optimizeDesc")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            disabled={syncing}
            onClick={() => void syncFromWeekly()}
          >
            {syncing ? t("budget.syncing") : t("budget.syncFromWeekly")}
          </Button>
          <Button render={<Link href="/goals" />} className="rounded-full">
            {t("budget.optimizeGoals")}
          </Button>
        </div>
      </div>

      <Dialog
        open={deleteTarget != null}
        onOpenChange={(v) => {
          if (!v) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("budget.deleteTitle")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("budget.deleteConfirm", {
              name: deleteTarget?.categoryName ?? "",
            })}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() => void onDelete()}
            >
              {deleting ? t("common.saving") : t("common.delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
