"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  CalendarDays,
  Calculator,
  ChevronRight,
  Coins,
  Layers,
  MoreVertical,
  Plus,
  Zap,
} from "lucide-react";
import { api, peekApiCache } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/money";
import {
  debtProgressPct,
  portfolioFilterMatch,
  resolveDebtVisual,
  sortUpcomingDebtPayments,
  upcomingPayStatus,
} from "@/lib/debt-ui";
import type { Currency, DebtKind } from "@/types";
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
import { useI18n } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

type Debt = {
  _id: string;
  name: string;
  kind?: DebtKind;
  originalAmount: number;
  remainingAmount: number;
  currency: Currency;
  status: string;
  dueDate?: string;
  plannedPayment?: number;
  minimumPayment?: number;
  installmentMonths?: number;
  interestRate?: number;
};

type Account = {
  _id: string;
  name: string;
  currency: Currency;
  isActive: boolean;
};

type DebtDueItem = {
  debtId: string;
  name: string;
  currency: Currency;
  dueAmount: number;
  paidAmount: number;
  remainingDue: number;
  remainingAmount: number;
  dueDate?: string;
  monthlyPayment: number | null;
  installmentMonths: number | null;
  isInstallment: boolean;
};

type DebtsDueThisPeriod = {
  items: DebtDueItem[];
  totalDue: number;
  totalPaid: number;
  totalRemaining: number;
  currency: Currency;
  byCurrency: Array<{
    currency: Currency;
    totalDue: number;
    totalPaid: number;
    totalRemaining: number;
  }>;
};

type SimContext = {
  currency: Currency;
  income: number;
  spareCashFlow: number;
  suggestedBudget: number;
  cycleLabel: string;
  upcomingCycleLabel?: string;
  debtsDue?: DebtsDueThisPeriod;
  debtsDueUpcoming?: DebtsDueThisPeriod;
};

type PortfolioFilter = "all" | "active" | "completed";

const TENOR_PRESETS = [1, 3, 6, 9, 12, 18, 24];

function toDateInput(value?: string) {
  if (!value) return "";
  return new Date(value).toISOString().slice(0, 10);
}

function monthlyForTenor(remainingAmount: number, months: number) {
  if (remainingAmount <= 0 || months <= 0) return 0;
  return Math.ceil(remainingAmount / months);
}

function defaultTenor(debt: Debt) {
  if (debt.installmentMonths && debt.installmentMonths > 0) {
    return debt.installmentMonths;
  }
  const monthly = debt.plannedPayment ?? debt.minimumPayment ?? 0;
  if (monthly > 0 && debt.remainingAmount > 0) {
    return Math.max(1, Math.ceil(debt.remainingAmount / monthly));
  }
  return 6;
}

function statusLabel(
  status: string,
  t: (key: string, params?: Record<string, string | number>) => string
) {
  if (status === "ACTIVE") return t("debts.statusActive");
  if (status === "PAID") return t("debts.statusPaid");
  if (status === "CANCELLED") return t("debts.statusCancelled");
  return status;
}

export default function DebtsPage() {
  const { t, intlLocale } = useI18n();
  const [debts, setDebts] = useState<Debt[]>(
    () => peekApiCache<Debt[]>("/api/debts") ?? []
  );
  const [accounts, setAccounts] = useState<Account[]>(
    () =>
      peekApiCache<Account[]>("/api/accounts")?.filter((a) => a.isActive) ?? []
  );
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Debt | null>(null);
  const [formCurrency, setFormCurrency] = useState<Currency>("IDR");
  const [createMonths, setCreateMonths] = useState(6);
  const [createAmountMajor, setCreateAmountMajor] = useState(0);
  const [tenorByDebt, setTenorByDebt] = useState<Record<string, number>>(() => {
    const next: Record<string, number> = {};
    for (const debt of peekApiCache<Debt[]>("/api/debts") ?? []) {
      next[debt._id] = defaultTenor(debt);
    }
    return next;
  });
  const [savingTenor, setSavingTenor] = useState<string | null>(null);
  const { pending: creating, begin: beginCreate, end: endCreate } =
    useSubmitLock();
  const { pending: savingEdit, begin: beginEdit, end: endEdit } =
    useSubmitLock();
  const { pending: paying, begin: beginPay, end: endPay } = useSubmitLock();
  const { pending: deleting, begin: beginDelete, end: endDelete } =
    useSubmitLock();
  const { begin: beginTenor, end: endTenor } = useSubmitLock();
  const [simCtx, setSimCtx] = useState<SimContext | null>(
    () => peekApiCache<SimContext>("/api/debts/simulate") ?? null
  );
  const [filter, setFilter] = useState<PortfolioFilter>("active");

  const money = (amount: number, currency: Currency) =>
    formatMoney(amount, currency, intlLocale);

  const activeDebts = useMemo(
    () => debts.filter((d) => d.status === "ACTIVE"),
    [debts]
  );

  async function load() {
    const [debtList, accountList, ctx] = await Promise.all([
      api<Debt[]>("/api/debts"),
      api<Account[]>("/api/accounts"),
      api<SimContext>("/api/debts/simulate"),
    ]);
    setDebts(debtList);
    setAccounts(accountList.filter((a) => a.isActive));
    setSimCtx(ctx);
    setTenorByDebt((prev) => {
      const next: Record<string, number> = {};
      for (const d of debtList) {
        next[d._id] = prev[d._id] ?? defaultTenor(d);
      }
      return next;
    });
  }

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);

  const dueByDebtId = useMemo(() => {
    const map = new Map<string, DebtDueItem>();
    for (const item of simCtx?.debtsDue?.items ?? []) {
      map.set(item.debtId, item);
    }
    return map;
  }, [simCtx?.debtsDue?.items]);

  const primaryCurrency = simCtx?.currency ?? "IDR";

  const totalRemaining = useMemo(
    () =>
      activeDebts
        .filter((d) => d.currency === primaryCurrency)
        .reduce((s, d) => s + d.remainingAmount, 0),
    [activeDebts, primaryCurrency]
  );

  const progress = useMemo(() => {
    const scoped = debts.filter((d) => d.currency === primaryCurrency);
    const original = scoped.reduce((s, d) => s + d.originalAmount, 0);
    const remaining = scoped
      .filter((d) => d.status === "ACTIVE")
      .reduce((s, d) => s + d.remainingAmount, 0);
    const paid = Math.max(0, original - remaining);
    const pct = debtProgressPct(original, remaining);
    return { original, remaining, paid, pct };
  }, [debts, primaryCurrency]);

  const upcoming = useMemo(
    () =>
      sortUpcomingDebtPayments(
        simCtx?.debtsDueUpcoming?.items ?? simCtx?.debtsDue?.items ?? []
      ),
    [simCtx?.debtsDueUpcoming?.items, simCtx?.debtsDue?.items]
  );

  const upcomingTotal = useMemo(
    () =>
      simCtx?.debtsDueUpcoming?.totalRemaining ??
      upcoming.reduce((s, d) => s + d.remainingDue, 0),
    [simCtx?.debtsDueUpcoming?.totalRemaining, upcoming]
  );

  const portfolio = useMemo(
    () => debts.filter((d) => portfolioFilterMatch(d.status, filter)),
    [debts, filter]
  );

  const counts = useMemo(
    () => ({
      all: debts.length,
      active: debts.filter((d) => d.status === "ACTIVE").length,
      completed: debts.filter(
        (d) => d.status === "PAID" || d.status === "CANCELLED"
      ).length,
    }),
    [debts]
  );

  function setTenor(debtId: string, months: number) {
    const safe = Math.min(600, Math.max(1, Math.floor(months) || 1));
    setTenorByDebt((prev) => ({ ...prev, [debtId]: safe }));
  }

  async function saveCicilan(debt: Debt, monthsOverride?: number) {
    if (savingTenor) return;
    const months =
      monthsOverride ?? tenorByDebt[debt._id] ?? defaultTenor(debt);
    const safe = Math.min(600, Math.max(1, Math.floor(months) || 1));
    setTenorByDebt((prev) => ({ ...prev, [debt._id]: safe }));
    const plannedPayment = monthlyForTenor(debt.remainingAmount, safe);
    if (!beginTenor()) return;
    setSavingTenor(debt._id);
    try {
      await api(`/api/debts/${debt._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          plannedPayment,
          installmentMonths: safe,
        }),
      });
      toast.success(
        t("debts.installmentSaved", {
          name: debt.name,
          amount: money(plannedPayment, debt.currency),
          months: safe,
        })
      );
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      setSavingTenor(null);
      endTenor();
    }
  }

  function pickTenor(debt: Debt, months: number) {
    setTenor(debt._id, months);
  }

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    const form = new FormData(e.currentTarget);
    const currency = String(form.get("currency")) as Currency;
    if (!beginCreate()) return;
    try {
      const originalAmount = toMinorUnits(
        Number(form.get("originalAmount")),
        currency
      );
      const months = Math.max(1, Number(form.get("installmentMonths")) || 6);
      const monthlyRaw = Number(form.get("plannedPayment"));
      const plannedPayment =
        monthlyRaw > 0
          ? toMinorUnits(monthlyRaw, currency)
          : monthlyForTenor(originalAmount, months);

      await api("/api/debts", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          kind: (form.get("kind") as DebtKind) || "CONSUMER",
          originalAmount,
          currency,
          dueDate: form.get("dueDate") || undefined,
          plannedPayment,
          installmentMonths: months,
        }),
      });
      toast.success(t("debts.created"));
      setOpen(false);
      setCreateAmountMajor(0);
      setCreateMonths(6);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endCreate();
    }
  }

  async function onEdit(e: React.FormEvent<HTMLFormElement>, debt: Debt) {
    e.preventDefault();
    if (savingEdit) return;
    const form = new FormData(e.currentTarget);
    if (!beginEdit()) return;
    try {
      const monthsRaw = Number(form.get("installmentMonths"));
      const monthlyRaw = Number(form.get("plannedPayment"));
      const originalAmount = toMinorUnits(
        Number(form.get("originalAmount")),
        debt.currency
      );
      const months = monthsRaw > 0 ? monthsRaw : undefined;
      const plannedPayment =
        monthlyRaw > 0
          ? toMinorUnits(monthlyRaw, debt.currency)
          : months
            ? monthlyForTenor(
                debt.remainingAmount > 0
                  ? Math.round(
                      (originalAmount * debt.remainingAmount) /
                        debt.originalAmount
                    )
                  : originalAmount,
                months
              )
            : undefined;

      await api(`/api/debts/${debt._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.get("name"),
          kind: (form.get("kind") as DebtKind) || undefined,
          originalAmount,
          dueDate: form.get("dueDate") || undefined,
          status: form.get("status") || undefined,
          plannedPayment,
          installmentMonths: months,
        }),
      });
      toast.success(t("debts.updated"));
      setEditOpen(null);
      setMenuOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endEdit();
    }
  }

  async function onPay(e: React.FormEvent<HTMLFormElement>, debtId: string) {
    e.preventDefault();
    if (paying) return;
    const form = new FormData(e.currentTarget);
    const debt = debts.find((d) => d._id === debtId);
    if (!debt) return;
    if (!beginPay()) return;
    try {
      await api(`/api/debts/${debtId}/payments`, {
        method: "POST",
        body: JSON.stringify({
          accountId: form.get("accountId"),
          amount: toMinorUnits(Number(form.get("amount")), debt.currency),
          date: form.get("date"),
        }),
      });
      toast.success(t("debts.paymentRecorded"));
      setPayOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endPay();
    }
  }

  async function onDelete() {
    if (!deleteTarget || deleting) return;
    if (!beginDelete()) return;
    try {
      await api(`/api/debts/${deleteTarget._id}`, { method: "DELETE" });
      toast.success(t("debts.deleted"));
      setDeleteTarget(null);
      setMenuOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endDelete();
    }
  }

  const createPreviewMonthly =
    createAmountMajor > 0 && createMonths > 0
      ? monthlyForTenor(
          toMinorUnits(createAmountMajor, formCurrency),
          createMonths
        )
      : 0;

  function formatDue(date?: string) {
    if (!date) return "—";
    return new Date(date).toLocaleDateString(intlLocale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function payStatusLabel(status: ReturnType<typeof upcomingPayStatus>) {
    if (status === "paid") return t("debts.payStatusPaid");
    if (status === "overdue") return t("debts.payStatusOverdue");
    if (status === "dueSoon") return t("debts.payStatusDueSoon");
    return t("debts.payStatusUpcoming");
  }

  return (
    <div className="space-y-5 pb-8 md:space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            {t("debts.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("debts.subtitle")}
          </p>
          {simCtx?.cycleLabel ? (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              <CalendarDays className="size-3.5" />
              {simCtx.cycleLabel}
            </p>
          ) : null}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end">
          <Button
            variant="outline"
            className="flex-1 rounded-full touch-manipulation sm:flex-none"
            render={<Link href="/debts/crush" />}
          >
            {t("debts.crushPlan")}
          </Button>
          <Button
            variant="outline"
            className="flex-1 rounded-full touch-manipulation sm:flex-none"
            render={<Link href="/debts/history" />}
          >
            {t("debts.historyTitle")}
          </Button>
          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (v) {
                setFormCurrency("IDR");
                setCreateMonths(6);
                setCreateAmountMajor(0);
              }
            }}
          >
            <DialogTrigger
              render={
                <Button className="gap-1.5 rounded-full touch-manipulation" />
              }
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">{t("debts.add")}</span>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("debts.newDebt")}</DialogTitle>
              </DialogHeader>
              <form className="space-y-3" onSubmit={onCreate}>
                <div className="space-y-2">
                  <Label>{t("common.name")}</Label>
                  <Input name="name" required />
                </div>
                <div className="space-y-2">
                  <Label>{t("debts.kind")}</Label>
                  <select
                    name="kind"
                    defaultValue="CONSUMER"
                    className="flex h-9 w-full rounded-md border px-3 text-sm"
                  >
                    <option value="CONSUMER">{t("debts.kindConsumer")}</option>
                    <option value="MORTGAGE">{t("debts.kindMortgage")}</option>
                    <option value="OTHER">{t("debts.kindOther")}</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>{t("debts.totalDebtAmount")}</Label>
                    <CurrencyAmountInput
                      name="originalAmount"
                      currency={formCurrency}
                      required
                      onValueChange={setCreateAmountMajor}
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
                  <Label>{t("debts.howManyMonths")}</Label>
                  <div className="flex flex-wrap gap-2">
                    {TENOR_PRESETS.map((m) => (
                      <Button
                        key={m}
                        type="button"
                        size="sm"
                        variant={createMonths === m ? "default" : "outline"}
                        onClick={() => setCreateMonths(m)}
                      >
                        {t("debts.monthsShort", { months: m })}
                      </Button>
                    ))}
                  </div>
                  <Input
                    name="installmentMonths"
                    type="number"
                    min={1}
                    max={600}
                    value={createMonths}
                    onChange={(e) =>
                      setCreateMonths(Math.max(1, Number(e.target.value) || 1))
                    }
                  />
                </div>
                {createPreviewMonthly > 0 ? (
                  <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                    <span className="text-muted-foreground">
                      {t("debts.payThisMonthApprox")}
                    </span>
                    <span className="font-mono font-semibold">
                      {money(createPreviewMonthly, formCurrency)}
                    </span>
                    <span className="text-muted-foreground">
                      {t("debts.timesMonths", { months: createMonths })}
                    </span>
                  </div>
                ) : null}
                <div className="space-y-2">
                  <Label>{t("debts.firstDueOptional")}</Label>
                  <Input name="dueDate" type="date" />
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
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <div className="finora-surface p-4">
          <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-destructive/15 text-destructive">
            <Layers className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("debts.kpiRemaining")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
            {money(totalRemaining, primaryCurrency)}
          </p>
        </div>
        <div className="finora-surface p-4">
          <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-warning/15 text-warning">
            <CalendarDays className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("debts.kpiUpcoming")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
            {money(upcomingTotal, primaryCurrency)}
          </p>
          {simCtx?.upcomingCycleLabel ? (
            <p className="mt-1 text-[11px] text-muted-foreground">
              {simCtx.upcomingCycleLabel}
            </p>
          ) : null}
        </div>
        <div className="finora-surface border-primary/30 bg-primary/10 p-4 col-span-2 xl:col-span-1">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary/20 text-primary">
              <Coins className="size-4" />
            </div>
            <span className="text-xl font-semibold tabular-nums text-primary md:text-2xl">
              {progress.pct}%
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("debts.kpiProgress")}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.min(progress.pct, 100)}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] tabular-nums text-muted-foreground">
            {money(progress.paid, primaryCurrency)} /{" "}
            {money(progress.original, primaryCurrency)}
          </p>
        </div>
      </div>

      {/* Upcoming + Strategy */}
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="finora-surface p-4 sm:p-5 lg:col-span-3">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-heading text-base font-semibold md:text-lg">
                {t("debts.upcomingTitle")}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {simCtx?.upcomingCycleLabel
                  ? t("debts.upcomingCycle", {
                      label: simCtx.upcomingCycleLabel,
                    })
                  : t("debts.upcomingNextPeriod")}
              </p>
            </div>
            <a
              href="#debt-portfolio"
              className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary hover:underline"
            >
              {t("debts.seeAll")}
              <ChevronRight className="size-3.5" />
            </a>
          </div>
          {upcoming.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              {t("debts.upcomingEmpty")}
            </p>
          ) : (
            <>
              <div className="mb-3 flex items-baseline justify-between gap-2 rounded-2xl border border-warning/30 bg-warning/10 px-3 py-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  {t("debts.upcomingTotal")}
                </span>
                <span className="text-base font-semibold tabular-nums tracking-tight">
                  {money(upcomingTotal, primaryCurrency)}
                </span>
              </div>
              <ul className="max-h-[28rem] space-y-2 overflow-y-auto pr-0.5">
                {upcoming.map((item) => {
                  const debt = debts.find((d) => d._id === item.debtId);
                  const visual = resolveDebtVisual(item.name, debt?.kind);
                  const Icon = visual.icon;
                  const status = upcomingPayStatus({
                    dueDate: item.dueDate,
                    remainingDue: item.remainingDue,
                  });
                  return (
                    <li
                      key={item.debtId}
                      className="flex items-center gap-3 rounded-2xl border border-border/70 bg-surface-elevated/40 px-3 py-3"
                    >
                      <span
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-xl",
                          visual.bg,
                          visual.fg
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {item.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDue(item.dueDate)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums">
                          {money(item.remainingDue, item.currency)}
                        </p>
                        <span
                          className={cn(
                            "mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            status === "paid" &&
                              "bg-primary/15 text-primary",
                            status === "upcoming" &&
                              "bg-primary/15 text-primary",
                            status === "dueSoon" &&
                              "bg-destructive/15 text-destructive",
                            status === "overdue" &&
                              "bg-destructive/20 text-destructive"
                          )}
                        >
                          {payStatusLabel(status)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <section className="space-y-3 lg:col-span-2">
          <h2 className="font-heading text-base font-semibold md:text-lg">
            {t("debts.strategyTitle")}
          </h2>
          <Link
            href="/debts/crush"
            className="finora-surface flex gap-3 border-primary/35 bg-primary/10 p-4 transition-colors hover:bg-primary/15"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/20 text-primary">
              <Zap className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{t("debts.crushPlan")}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t("debts.crushCardDesc")}
              </p>
            </div>
          </Link>
          <Link
            href="/simulator"
            className="finora-surface flex gap-3 border-violet-500/30 bg-violet-500/10 p-4 transition-colors hover:bg-violet-500/15"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
              <Calculator className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{t("debts.simulatorCard")}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t("debts.simulatorCardDesc")}
              </p>
            </div>
          </Link>
        </section>
      </div>

      {/* Portfolio */}
      <section id="debt-portfolio" className="space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-base font-semibold md:text-lg">
            {t("debts.portfolioTitle")}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                {
                  id: "all" as const,
                  label: t("debts.filterAll", { count: String(counts.all) }),
                },
                {
                  id: "active" as const,
                  label: t("debts.filterActive", {
                    count: String(counts.active),
                  }),
                },
                {
                  id: "completed" as const,
                  label: t("debts.filterCompleted", {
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
        </div>

        {portfolio.length === 0 ? (
          <div className="finora-surface flex min-h-28 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
            {debts.length === 0 ? t("debts.emptyHint") : t("debts.filterEmpty")}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {portfolio.map((debt) => {
              const months = tenorByDebt[debt._id] ?? defaultTenor(debt);
              const monthly = monthlyForTenor(debt.remainingAmount, months);
              const savedMonthly =
                debt.plannedPayment ?? debt.minimumPayment ?? 0;
              const dirty =
                debt.status === "ACTIVE" &&
                (debt.installmentMonths !== months ||
                  (savedMonthly > 0 && savedMonthly !== monthly) ||
                  savedMonthly === 0);
              const dueItem = dueByDebtId.get(debt._id);
              const payThisPeriod = dirty
                ? monthly
                : (dueItem?.remainingDue ?? monthly);
              const pct = debtProgressPct(
                debt.originalAmount,
                debt.remainingAmount
              );
              const visual = resolveDebtVisual(debt.name, debt.kind);
              const Icon = visual.icon;

              return (
                <div key={debt._id} className="finora-surface flex flex-col gap-3 p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        "flex size-11 shrink-0 items-center justify-center rounded-2xl",
                        visual.bg,
                        visual.fg
                      )}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{debt.name}</p>
                          <span className="mt-1 inline-flex rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {t(visual.typeLabelKey)}
                          </span>
                        </div>
                        <div className="relative shrink-0">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            onClick={() =>
                              setMenuOpen((v) =>
                                v === debt._id ? null : debt._id
                              )
                            }
                            aria-label="More"
                          >
                            <MoreVertical className="size-4" />
                          </Button>
                          {menuOpen === debt._id ? (
                            <div className="absolute right-0 z-20 mt-1 min-w-[8rem] rounded-xl border border-border bg-card p-1 shadow-lg">
                              <button
                                type="button"
                                className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                                onClick={() => {
                                  setMenuOpen(null);
                                  setEditOpen(debt._id);
                                }}
                              >
                                {t("common.edit")}
                              </button>
                              <button
                                type="button"
                                className="block w-full rounded-lg px-3 py-2 text-left text-sm text-destructive hover:bg-muted"
                                onClick={() => {
                                  setMenuOpen(null);
                                  setDeleteTarget(debt);
                                }}
                              >
                                {t("common.delete")}
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-2 text-sm tabular-nums text-muted-foreground">
                        {t("debts.remaining")}:{" "}
                        <span className="font-medium text-foreground">
                          {money(debt.remainingAmount, debt.currency)}
                        </span>{" "}
                        / {money(debt.originalAmount, debt.currency)}
                      </p>
                    </div>
                  </div>

                  {debt.originalAmount > 0 ? (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>{t("debts.progressPaid")}</span>
                        <span className="tabular-nums">{pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${Math.min(pct, 100)}%` }}
                        />
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      {t("debts.monthlyInstallment")}:{" "}
                      <span className="font-medium tabular-nums text-foreground">
                        {money(
                          dirty ? monthly : savedMonthly || monthly,
                          debt.currency
                        )}
                      </span>
                    </span>
                    <span>
                      {t("debts.nextDue")}:{" "}
                      <span className="font-medium text-foreground">
                        {formatDue(debt.dueDate)}
                      </span>
                    </span>
                    <span>{statusLabel(debt.status, t)}</span>
                  </div>

                  {debt.status === "ACTIVE" && debt.remainingAmount > 0 ? (
                    <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3">
                      <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        {t("debts.howManyMonths")}
                      </Label>
                      <div className="flex flex-wrap gap-1.5">
                        {TENOR_PRESETS.map((m) => (
                          <Button
                            key={m}
                            type="button"
                            size="sm"
                            variant={months === m ? "default" : "outline"}
                            className="h-8 px-2.5"
                            onClick={() => pickTenor(debt, m)}
                          >
                            {m}
                          </Button>
                        ))}
                      </div>
                      <div className="rounded-lg border border-primary/20 bg-background px-3 py-2">
                        <p className="text-xs text-muted-foreground">
                          {t("debts.payThisMonth")}
                        </p>
                        <p className="font-heading text-xl font-semibold tabular-nums">
                          {money(payThisPeriod, debt.currency)}
                        </p>
                      </div>
                      {dirty ? (
                        <Button
                          type="button"
                          variant="secondary"
                          className="w-full rounded-full"
                          disabled={savingTenor != null}
                          onClick={() => saveCicilan(debt)}
                        >
                          {savingTenor === debt._id
                            ? t("debts.savingInstallment")
                            : t("debts.saveInstallment")}
                        </Button>
                      ) : (
                        <p className="text-center text-[11px] text-muted-foreground">
                          {t("debts.installmentPersisted", {
                            amount: money(savedMonthly, debt.currency),
                          })}
                        </p>
                      )}
                    </div>
                  ) : null}

                  {debt.status === "ACTIVE" ? (
                    <Dialog
                      open={payOpen === debt._id}
                      onOpenChange={(v) => setPayOpen(v ? debt._id : null)}
                    >
                      <DialogTrigger
                        render={
                          <Button className="w-full rounded-full touch-manipulation" />
                        }
                      >
                        {t("debts.recordPayment")}
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>
                            {t("debts.payDebt", { name: debt.name })}
                          </DialogTitle>
                        </DialogHeader>
                        <form
                          className="space-y-3"
                          onSubmit={(e) => onPay(e, debt._id)}
                        >
                          <div className="space-y-2">
                            <Label>{t("transactions.fromAccount")}</Label>
                            <select
                              name="accountId"
                              className="flex h-9 w-full rounded-md border px-3 text-sm"
                              required
                            >
                              {accounts
                                .filter((a) => a.currency === debt.currency)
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
                              currency={debt.currency}
                              required
                              defaultValue={
                                monthly > 0
                                  ? fromMinorUnits(monthly, debt.currency)
                                  : undefined
                              }
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>{t("common.date")}</Label>
                            <Input
                              name="date"
                              type="date"
                              required
                              defaultValue={new Date()
                                .toISOString()
                                .slice(0, 10)}
                            />
                          </div>
                          <Button
                            type="submit"
                            className="w-full rounded-full"
                            disabled={paying}
                          >
                            {paying ? t("common.saving") : t("debts.savePayment")}
                          </Button>
                        </form>
                      </DialogContent>
                    </Dialog>
                  ) : null}

                  <Dialog
                    open={editOpen === debt._id}
                    onOpenChange={(v) => setEditOpen(v ? debt._id : null)}
                  >
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>
                          {t("debts.editDebt", { name: debt.name })}
                        </DialogTitle>
                      </DialogHeader>
                      <form
                        key={debt._id + String(debt.originalAmount) + debt.name}
                        className="space-y-3"
                        onSubmit={(e) => onEdit(e, debt)}
                      >
                        <div className="space-y-2">
                          <Label>{t("common.name")}</Label>
                          <Input name="name" required defaultValue={debt.name} />
                        </div>
                        <div className="space-y-2">
                          <Label>{t("debts.kind")}</Label>
                          <select
                            name="kind"
                            defaultValue={debt.kind ?? "CONSUMER"}
                            className="flex h-9 w-full rounded-md border px-3 text-sm"
                          >
                            <option value="CONSUMER">
                              {t("debts.kindConsumer")}
                            </option>
                            <option value="MORTGAGE">
                              {t("debts.kindMortgage")}
                            </option>
                            <option value="OTHER">{t("debts.kindOther")}</option>
                          </select>
                        </div>
                        <div className="space-y-2">
                          <Label>{t("debts.originalAmount")}</Label>
                          <CurrencyAmountInput
                            name="originalAmount"
                            currency={debt.currency}
                            defaultValue={fromMinorUnits(
                              debt.originalAmount,
                              debt.currency
                            )}
                            required
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-2">
                            <Label>{t("debts.monthlyInstallment")}</Label>
                            <CurrencyAmountInput
                              name="plannedPayment"
                              currency={debt.currency}
                              allowEmpty
                              defaultValue={
                                savedMonthly > 0
                                  ? fromMinorUnits(savedMonthly, debt.currency)
                                  : monthly > 0
                                    ? fromMinorUnits(monthly, debt.currency)
                                    : undefined
                              }
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>{t("debts.tenorMonths")}</Label>
                            <Input
                              name="installmentMonths"
                              type="number"
                              min={1}
                              max={600}
                              defaultValue={months}
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label>{t("debts.dueDate")}</Label>
                          <Input
                            name="dueDate"
                            type="date"
                            defaultValue={toDateInput(debt.dueDate)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>{t("common.status")}</Label>
                          <select
                            name="status"
                            className="flex h-9 w-full rounded-md border px-3 text-sm"
                            defaultValue={debt.status}
                          >
                            <option value="ACTIVE">
                              {t("debts.statusActive")}
                            </option>
                            <option value="PAID">{t("debts.statusPaid")}</option>
                            <option value="CANCELLED">
                              {t("debts.statusCancelled")}
                            </option>
                          </select>
                        </div>
                        <Button
                          type="submit"
                          className="w-full rounded-full"
                          disabled={savingEdit}
                        >
                          {savingEdit
                            ? t("common.saving")
                            : t("debts.saveChanges")}
                        </Button>
                      </form>
                    </DialogContent>
                  </Dialog>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Dialog
        open={deleteTarget != null}
        onOpenChange={(v) => {
          if (!v) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("debts.deleteTitle")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t("debts.deleteConfirm", { name: deleteTarget?.name ?? "" })}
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
