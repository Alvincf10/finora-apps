"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronRight,
  Layers,
  PiggyBank,
  Plus,
  Target,
} from "lucide-react";
import { api, peekApiCache } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { formatMoney, toMinorUnits, fromMinorUnits, percent } from "@/lib/money";
import {
  idealSavingsToTarget,
  simulateDailySavings,
} from "@/lib/financial/goal-simulation";
import {
  GOAL_FLAG_ICON,
  goalFilterMatch,
  projectOverallMonths,
  resolveGoalVisual,
  sortGoals,
  type GoalFilter,
  type GoalSort,
} from "@/lib/goal-ui";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CurrencyAmountInput } from "@/components/currency-amount-input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Goal = {
  _id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency: Currency;
  status: string;
  targetDate?: string;
  goalType?: string;
  notes?: string;
};

type Account = {
  _id: string;
  name: string;
  currency: Currency;
  isActive: boolean;
};

function formatDuration(
  days: number,
  t: (key: string, params?: Record<string, string | number>) => string
) {
  if (days <= 0) return t("goals.alreadyReached");
  if (days === 1) return t("goals.durationDay");
  if (days < 14) return t("goals.durationDays", { days });
  if (days < 60) {
    return t("goals.durationWeeks", {
      weeks: Math.ceil(days / 7),
      days,
    });
  }
  const months = Math.ceil(days / 30);
  return months === 1
    ? t("goals.durationMonth", { months, days })
    : t("goals.durationMonths", { months, days });
}

function toDateInput(value?: string) {
  if (!value) return "";
  return new Date(value).toISOString().slice(0, 10);
}

function GoalMark({
  name,
  goalType,
  size = "md",
}: {
  name: string;
  goalType?: string;
  size?: "sm" | "md";
}) {
  const visual = resolveGoalVisual(name, goalType);
  const Icon = visual.icon;
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-2xl",
        visual.bg,
        visual.fg,
        size === "sm" ? "size-10" : "size-12"
      )}
    >
      <Icon className={size === "sm" ? "size-4" : "size-5"} />
    </span>
  );
}

export default function GoalsPage() {
  const { t, intlLocale } = useI18n();
  const [goals, setGoals] = useState<Goal[]>(
    () => peekApiCache<Goal[]>("/api/goals") ?? []
  );
  const [accounts, setAccounts] = useState<Account[]>(
    () => peekApiCache<Account[]>("/api/accounts")?.filter((a) => a.isActive) ?? []
  );
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState<string | null>(null);
  const [contributeOpen, setContributeOpen] = useState<string | null>(null);
  const [formCurrency, setFormCurrency] = useState<Currency>("IDR");
  const [filter, setFilter] = useState<GoalFilter>("active");
  const [sort, setSort] = useState<GoalSort>("nearest");
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const cached = peekApiCache<Goal[]>("/api/goals") ?? [];
    return (
      cached.find((g) => g.status === "ACTIVE")?._id ?? cached[0]?._id ?? null
    );
  });
  const [dailyMajor, setDailyMajor] = useState(0);
  const { pending: creating, begin: beginCreate, end: endCreate } =
    useSubmitLock();
  const { pending: savingEdit, begin: beginEdit, end: endEdit } =
    useSubmitLock();
  const { pending: contributing, begin: beginContribute, end: endContribute } =
    useSubmitLock();

  async function load() {
    const [goalList, accountList] = await Promise.all([
      api<Goal[]>("/api/goals"),
      api<Account[]>("/api/accounts"),
    ]);
    setGoals(goalList);
    setAccounts(accountList.filter((a) => a.isActive));
    setSelectedId((prev) => {
      if (prev && goalList.some((g) => g._id === prev)) return prev;
      return goalList.find((g) => g.status === "ACTIVE")?._id ?? goalList[0]?._id ?? null;
    });
  }

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    const form = new FormData(e.currentTarget);
    const currency = String(form.get("currency")) as Currency;
    if (!beginCreate()) return;
    try {
      await api("/api/goals", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          targetAmount: toMinorUnits(Number(form.get("targetAmount")), currency),
          currency,
          targetDate: form.get("targetDate") || undefined,
        }),
      });
      toast.success(t("goals.created"));
      setOpen(false);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endCreate();
    }
  }

  async function onEdit(e: React.FormEvent<HTMLFormElement>, goal: Goal) {
    e.preventDefault();
    if (savingEdit) return;
    const form = new FormData(e.currentTarget);
    if (!beginEdit()) return;
    try {
      await api(`/api/goals/${goal._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.get("name"),
          targetAmount: toMinorUnits(
            Number(form.get("targetAmount")),
            goal.currency
          ),
          targetDate: form.get("targetDate") || undefined,
          currentAmount: toMinorUnits(
            Number(form.get("currentAmount")),
            goal.currency
          ),
        }),
      });
      toast.success(t("goals.updated"));
      setEditOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endEdit();
    }
  }

  async function onContribute(
    e: React.FormEvent<HTMLFormElement>,
    goalId: string
  ) {
    e.preventDefault();
    if (contributing) return;
    const form = new FormData(e.currentTarget);
    const goal = goals.find((g) => g._id === goalId);
    if (!goal) return;
    if (!beginContribute()) return;
    try {
      await api(`/api/goals/${goalId}`, {
        method: "POST",
        body: JSON.stringify({
          accountId: form.get("accountId"),
          amount: toMinorUnits(Number(form.get("amount")), goal.currency),
          date: form.get("date") || undefined,
        }),
      });
      toast.success(t("goals.contributionAdded"));
      setContributeOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endContribute();
    }
  }

  const currency = useMemo(() => {
    const idr = goals.find((g) => g.currency === "IDR");
    return idr?.currency ?? goals[0]?.currency ?? ("IDR" as Currency);
  }, [goals]);

  const scoped = useMemo(
    () => goals.filter((g) => g.currency === currency),
    [goals, currency]
  );

  const activeScoped = useMemo(
    () => scoped.filter((g) => g.status === "ACTIVE"),
    [scoped]
  );

  const totals = useMemo(() => {
    const relevant = scoped.filter(
      (g) => g.status === "ACTIVE" || g.status === "COMPLETED"
    );
    const saved = relevant.reduce((s, g) => s + g.currentAmount, 0);
    const target = relevant.reduce((s, g) => s + g.targetAmount, 0);
    const remaining = Math.max(0, target - saved);
    const activeCount = activeScoped.length;
    const totalCount = relevant.length;
    const overallPct = percent(saved, target);
    return { saved, target, remaining, activeCount, totalCount, overallPct };
  }, [scoped, activeScoped]);

  const projectionMonths = useMemo(() => {
    const rows = activeScoped.map((g) => {
      const ideal = idealSavingsToTarget(
        g.targetAmount,
        g.currentAmount,
        g.targetDate
      );
      return {
        status: g.status,
        targetAmount: g.targetAmount,
        currentAmount: g.currentAmount,
        idealMonthly: ideal.idealMonthly,
      };
    });
    return projectOverallMonths(rows);
  }, [activeScoped]);

  const filtered = useMemo(() => {
    const list = scoped.filter((g) => goalFilterMatch(g.status, filter));
    return sortGoals(list, sort);
  }, [scoped, filter, sort]);

  const selected =
    filtered.find((g) => g._id === selectedId) ??
    filtered[0] ??
    null;

  useEffect(() => {
    setDailyMajor(0);
  }, [selected?._id]);

  const counts = useMemo(
    () => ({
      all: scoped.length,
      active: scoped.filter((g) => g.status === "ACTIVE").length,
      completed: scoped.filter(
        (g) => g.status === "COMPLETED" || g.status === "CANCELLED"
      ).length,
    }),
    [scoped]
  );

  function money(amount: number, cur: Currency = currency) {
    return formatMoney(amount, cur, intlLocale);
  }

  function formatDate(value?: string) {
    if (!value) return "—";
    return new Date(value).toLocaleDateString(intlLocale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  const FlagIcon = GOAL_FLAG_ICON;

  function renderDetail(goal: Goal) {
    const progress = percent(goal.currentAmount, goal.targetAmount);
    const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
    const ideal = idealSavingsToTarget(
      goal.targetAmount,
      goal.currentAmount,
      goal.targetDate
    );
    const sim = simulateDailySavings(
      goal.targetAmount,
      goal.currentAmount,
      toMinorUnits(dailyMajor, goal.currency)
    );
    const dateOpts: Intl.DateTimeFormatOptions = {
      day: "numeric",
      month: "long",
      year: "numeric",
    };
    const monthsLeft =
      ideal.daysLeft != null ? Math.max(1, Math.ceil(ideal.daysLeft / 30)) : null;

    return (
      <div className="finora-surface flex h-full flex-col gap-4 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <GoalMark name={goal.name} goalType={goal.goalType} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-heading text-lg font-semibold">
                {goal.name}
              </h3>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                  goal.status === "ACTIVE"
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {goal.status}
              </span>
            </div>
            {goal.notes ? (
              <p className="mt-1 text-sm text-muted-foreground">{goal.notes}</p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("goals.detailHint")}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">{t("goals.progress")}</span>
            <span className="font-semibold tabular-nums text-primary">
              {progress}%
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-muted/40 px-2 py-2">
              <p className="text-muted-foreground">{t("goals.saved")}</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {money(goal.currentAmount, goal.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 px-2 py-2">
              <p className="text-muted-foreground">{t("goals.target")}</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {money(goal.targetAmount, goal.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 px-2 py-2">
              <p className="text-muted-foreground">{t("goals.remainingLabel")}</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {money(remaining, goal.currency)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5 text-sm">
          <p className="text-xs text-muted-foreground">{t("goals.deadline")}</p>
          <p className="mt-0.5 font-medium">
            {goal.targetDate
              ? `${formatDate(goal.targetDate)}${
                  ideal.isOverdue
                    ? ` · ${t("goals.overdueShort")}`
                    : monthsLeft
                      ? ` (${t("goals.monthsLeft", { months: monthsLeft })})`
                      : ""
                }`
              : t("goals.noTargetDateHint")}
          </p>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold">{t("goals.idealPace")}</p>
          {ideal.isOverdue ? (
            <p className="text-sm text-destructive">{t("goals.overdueHint")}</p>
          ) : ideal.hasTargetDate && ideal.idealDaily != null ? (
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  [t("goals.perDay"), ideal.idealDaily],
                  [t("goals.perWeek"), ideal.idealWeekly ?? 0],
                  [t("goals.perMonth"), ideal.idealMonthly ?? 0],
                ] as const
              ).map(([label, amount]) => (
                <div
                  key={label}
                  className="rounded-xl border border-primary/25 bg-primary/10 px-2 py-2.5 text-center"
                >
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p className="mt-1 text-xs font-semibold tabular-nums text-primary sm:text-sm">
                    {money(amount, goal.currency)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("goals.noTargetDateHint")}
            </p>
          )}
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold">{t("goals.simulatorTitle")}</p>
          <div className="mb-3 grid grid-cols-3 gap-2">
            {ideal.horizons.map((h) => (
              <div
                key={h.months}
                className="rounded-xl border border-border bg-card px-2 py-2.5 text-center"
              >
                <p className="text-[11px] text-muted-foreground">
                  {t("goals.horizonMonths", { months: h.months })}
                </p>
                <p className="mt-1 text-xs font-semibold tabular-nums sm:text-sm">
                  {money(h.daily, goal.currency)}
                  <span className="font-normal text-muted-foreground">
                    {t("common.perDay")}
                  </span>
                </p>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <Label className="text-xs">{t("goals.dailySaveLabel")}</Label>
            <CurrencyAmountInput
              currency={goal.currency}
              value={dailyMajor}
              onValueChange={setDailyMajor}
              allowEmpty
              placeholder={t("goals.dailyPlaceholder")}
            />
            {dailyMajor > 0 && remaining > 0 ? (
              <p className="text-sm">
                {t("goals.reachIn", {
                  duration: formatDuration(sim.daysNeeded, t),
                })}
                {sim.reachDate ? (
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t("goals.estimatedDate", {
                      date: new Date(sim.reachDate).toLocaleDateString(
                        intlLocale,
                        dateOpts
                      ),
                    })}
                  </span>
                ) : null}
              </p>
            ) : remaining <= 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("goals.alreadyCompleted")}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t("goals.enterDaily")}
              </p>
            )}
          </div>
        </div>

        <div className="mt-auto flex flex-col gap-2 pt-2 sm:flex-row">
          {goal.status === "ACTIVE" ? (
            <Dialog
              open={contributeOpen === goal._id}
              onOpenChange={(v) => setContributeOpen(v ? goal._id : null)}
            >
              <DialogTrigger
                render={
                  <Button className="flex-1 gap-1.5 rounded-full touch-manipulation" />
                }
              >
                <Plus className="size-4" />
                {t("goals.contribute")}
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {t("goals.contributeTo", { name: goal.name })}
                  </DialogTitle>
                </DialogHeader>
                <form
                  className="space-y-3"
                  onSubmit={(e) => onContribute(e, goal._id)}
                >
                  <div className="space-y-2">
                    <Label>{t("goals.fromAccount")}</Label>
                    <select
                      name="accountId"
                      className="flex h-9 w-full rounded-md border px-3 text-sm"
                      required
                    >
                      {accounts
                        .filter((a) => a.currency === goal.currency)
                        .map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t("common.amount")}</Label>
                    <CurrencyAmountInput
                      name="amount"
                      currency={goal.currency}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("common.date")}</Label>
                    <Input
                      name="date"
                      type="date"
                      defaultValue={new Date().toISOString().slice(0, 10)}
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full rounded-full"
                    disabled={contributing}
                  >
                    {contributing ? t("common.saving") : t("common.save")}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          ) : null}
          <Dialog
            open={editOpen === goal._id}
            onOpenChange={(v) => setEditOpen(v ? goal._id : null)}
          >
            <DialogTrigger
              render={
                <Button
                  variant="outline"
                  className="flex-1 rounded-full touch-manipulation"
                />
              }
            >
              {t("common.edit")}
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {t("common.editNamed", { name: goal.name })}
                </DialogTitle>
              </DialogHeader>
              <form
                key={
                  goal._id +
                  String(goal.targetAmount) +
                  String(goal.currentAmount) +
                  String(goal.targetDate ?? "") +
                  goal.name
                }
                className="space-y-3"
                onSubmit={(e) => onEdit(e, goal)}
              >
                <div className="space-y-2">
                  <Label>{t("common.name")}</Label>
                  <Input name="name" required defaultValue={goal.name} />
                </div>
                <div className="space-y-2">
                  <Label>{t("goals.savedAmount")}</Label>
                  <CurrencyAmountInput
                    name="currentAmount"
                    currency={goal.currency}
                    required
                    defaultValue={fromMinorUnits(
                      goal.currentAmount,
                      goal.currency
                    )}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("goals.savedAmountHint")}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>{t("goals.targetAmount")}</Label>
                  <CurrencyAmountInput
                    name="targetAmount"
                    currency={goal.currency}
                    required
                    defaultValue={fromMinorUnits(
                      goal.targetAmount,
                      goal.currency
                    )}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("goals.targetDate")}</Label>
                  <Input
                    name="targetDate"
                    type="date"
                    defaultValue={toDateInput(goal.targetDate)}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full rounded-full"
                  disabled={savingEdit}
                >
                  {savingEdit ? t("common.saving") : t("common.saveChanges")}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-8 md:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            {t("goals.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("goals.subtitle")}
          </p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (v) setFormCurrency("IDR");
          }}
        >
          <DialogTrigger
            render={
              <Button className="gap-1.5 rounded-full touch-manipulation" />
            }
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">{t("goals.add")}</span>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("goals.newGoal")}</DialogTitle>
            </DialogHeader>
            <form className="space-y-3" onSubmit={onCreate}>
              <div className="space-y-2">
                <Label>{t("common.name")}</Label>
                <Input
                  name="name"
                  required
                  placeholder={t("goals.namePlaceholder")}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>{t("goals.target")}</Label>
                  <CurrencyAmountInput
                    name="targetAmount"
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
              <div className="space-y-2">
                <Label>{t("goals.targetDate")}</Label>
                <Input name="targetDate" type="date" />
              </div>
              <Button
                type="submit"
                className="w-full rounded-full"
                disabled={creating}
              >
                {creating ? t("common.saving") : t("common.create")}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="finora-surface p-4">
          <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <PiggyBank className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">{t("goals.kpiSaved")}</p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
            {money(totals.saved)}
          </p>
        </div>
        <div className="finora-surface p-4">
          <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-secondary/15 text-secondary">
            <Target className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">{t("goals.kpiTarget")}</p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
            {money(totals.target)}
          </p>
        </div>
        <div className="finora-surface p-4">
          <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Layers className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("goals.kpiRemaining")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
            {money(totals.remaining)}
          </p>
        </div>
        <div className="finora-surface border-primary/30 bg-primary/10 p-4">
          <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-warning/15 text-warning">
            <FlagIcon className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">{t("goals.kpiActive")}</p>
          <p className="mt-1 text-lg font-semibold tracking-tight md:text-2xl">
            {t("goals.activeOfTotal", {
              active: String(totals.activeCount),
              total: String(totals.totalCount),
            })}
          </p>
        </div>
      </div>

      {/* Overall progress + projection */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="finora-surface p-4 sm:p-5 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-semibold md:text-lg">
              {t("goals.overallProgress")}
            </h2>
            <span className="text-sm font-semibold tabular-nums text-primary">
              {totals.overallPct}%
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${Math.min(totals.overallPct, 100)}%` }}
            />
          </div>
          <p className="mt-2 text-sm tabular-nums text-muted-foreground">
            {money(totals.saved)} {t("goals.ofTarget")} {money(totals.target)}
          </p>
        </section>
        <section className="finora-surface flex flex-col justify-center gap-2 p-4 sm:p-5 lg:col-span-2">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="size-4 text-primary" />
            {t("goals.projectionTitle")}
          </div>
          <p className="font-heading text-2xl font-semibold tracking-tight md:text-3xl">
            {projectionMonths == null
              ? "—"
              : projectionMonths === 0
                ? t("goals.alreadyReached")
                : t("goals.projectionMonths", { months: projectionMonths })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("goals.projectionHint")}
          </p>
        </section>
      </div>

      {/* Portfolio + detail */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-base font-semibold md:text-lg">
            {t("goals.portfolioTitle")}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  {
                    id: "all" as const,
                    label: t("goals.filterAll", { count: String(counts.all) }),
                  },
                  {
                    id: "active" as const,
                    label: t("goals.filterActive", {
                      count: String(counts.active),
                    }),
                  },
                  {
                    id: "completed" as const,
                    label: t("goals.filterCompleted", {
                      count: String(counts.completed),
                    }),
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
            <select
              className="h-8 rounded-full border border-border bg-card px-3 text-xs"
              value={sort}
              onChange={(e) => setSort(e.target.value as GoalSort)}
            >
              <option value="nearest">{t("goals.sortNearest")}</option>
              <option value="progressHigh">{t("goals.sortProgressHigh")}</option>
              <option value="progressLow">{t("goals.sortProgressLow")}</option>
              <option value="targetHigh">{t("goals.sortTargetHigh")}</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="finora-surface flex min-h-28 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
            {goals.length === 0 ? t("goals.empty") : t("goals.filterEmpty")}
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="space-y-3 lg:col-span-2">
              {filtered.map((goal) => {
                const progress = percent(goal.currentAmount, goal.targetAmount);
                const isSelected = selected?._id === goal._id;
                return (
                  <button
                    key={goal._id}
                    type="button"
                    onClick={() => setSelectedId(goal._id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left transition-colors touch-manipulation sm:p-4",
                      isSelected
                        ? "border-primary/50 bg-primary/10 ring-1 ring-primary/40"
                        : "border-border hover:bg-muted/40"
                    )}
                  >
                    <GoalMark
                      name={goal.name}
                      goalType={goal.goalType}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-semibold">{goal.name}</p>
                        <span className="shrink-0 text-xs font-semibold tabular-nums text-primary">
                          {progress}%
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDate(goal.targetDate)}
                      </p>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.min(progress, 100)}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs tabular-nums text-muted-foreground md:hidden">
                        {money(goal.currentAmount, goal.currency)} /{" "}
                        {money(goal.targetAmount, goal.currency)}
                      </p>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground md:hidden" />
                  </button>
                );
              })}
            </div>
            <div className="lg:col-span-3">
              {selected ? (
                renderDetail(selected)
              ) : (
                <div className="finora-surface flex min-h-48 items-center justify-center p-6 text-sm text-muted-foreground">
                  {t("goals.selectHint")}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
