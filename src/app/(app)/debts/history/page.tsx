"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Flag,
  Layers,
  ListFilter,
  Pencil,
  Search,
} from "lucide-react";
import { api } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  groupDebtHistoryByMonth,
  sumPaymentHistoryMonthTotals,
} from "@/lib/financial/debt-history";
import { debtProgressPct, resolveDebtVisual } from "@/lib/debt-ui";
import { formatMoney } from "@/lib/money";
import type { Currency, DebtKind } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BudgetSpendBars } from "@/components/charts/budget-spend-bars";
import { useI18n } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

type HistoryPayment = {
  _id: string;
  title: string;
  notes?: string;
  debtId: string;
  debtName: string;
  debtKind?: DebtKind;
  debtStatus: string;
  debtRemaining: number;
  debtOriginal: number;
  debtMonthly: number | null;
  accountId: string;
  accountName: string;
  amount: number;
  currency: Currency;
  date: string;
  sortAt: string;
  transactionId: string | null;
};

type ClosedDebt = {
  _id: string;
  name: string;
  kind?: DebtKind;
  originalAmount: number;
  remainingAmount: number;
  currency: Currency;
  status: string;
  lastPaidAt: string | null;
  sortAt: string;
};

type HistoryResponse = {
  payments: HistoryPayment[];
  closedDebts: ClosedDebt[];
  summary: {
    totalPaid: number;
    currency: Currency;
    paymentCount: number;
    closedCount: number;
  };
  monthlySeries: Array<{ key: string; label: string; amount: number }>;
};

const PREVIEW_COUNT = 5;

export default function DebtHistoryPage() {
  const { t, intlLocale } = useI18n();
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [debtFilter, setDebtFilter] = useState<string>("all");
  const [periodFilter, setPeriodFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [detail, setDetail] = useState<HistoryPayment | null>(null);
  const [editDebt, setEditDebt] = useState<ClosedDebt | null>(null);
  const { pending: savingEdit, begin: beginEdit, end: endEdit } =
    useSubmitLock();

  const money = (amount: number, currency: Currency) =>
    formatMoney(amount, currency, intlLocale);

  async function load() {
    const payload = await api<HistoryResponse>("/api/debts/history");
    setData(payload);
    const first = groupDebtHistoryByMonth(payload.payments, intlLocale)[0];
    if (first) {
      setExpanded({ [first.key]: true });
    }
  }

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);

  const debtOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of data?.payments ?? []) {
      map.set(p.debtId, p.debtName);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [data?.payments]);

  const periodOptions = useMemo(() => {
    const keys = new Set<string>();
    for (const p of data?.payments ?? []) {
      const d = new Date(p.date);
      keys.add(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
      );
    }
    return [...keys].sort((a, b) => b.localeCompare(a));
  }, [data?.payments]);

  const filteredPayments = useMemo(() => {
    let list = data?.payments ?? [];
    if (debtFilter !== "all") {
      list = list.filter((p) => p.debtId === debtFilter);
    }
    if (periodFilter !== "all") {
      list = list.filter((p) => {
        const d = new Date(p.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        return key === periodFilter;
      });
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.debtName.toLowerCase().includes(q) ||
          p.accountName.toLowerCase().includes(q)
      );
    }
    return list;
  }, [data?.payments, debtFilter, periodFilter, query]);

  const monthGroups = useMemo(
    () => groupDebtHistoryByMonth(filteredPayments, intlLocale),
    [filteredPayments, intlLocale]
  );

  const chartData = useMemo(
    () =>
      (data?.monthlySeries ?? []).map((p) => ({
        label: p.label,
        amount: p.amount,
      })),
    [data?.monthlySeries]
  );

  async function onEditClosed(
    e: React.FormEvent<HTMLFormElement>,
    debt: ClosedDebt
  ) {
    e.preventDefault();
    if (savingEdit) return;
    const form = new FormData(e.currentTarget);
    if (!beginEdit()) return;
    try {
      await api(`/api/debts/${debt._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.get("name"),
          status: form.get("status") || undefined,
        }),
      });
      toast.success(t("debts.updated"));
      setEditDebt(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endEdit();
    }
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleDateString(intlLocale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function periodLabel(key: string) {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(intlLocale, {
      month: "long",
      year: "numeric",
    });
  }

  const summary = data?.summary;
  const currency = summary?.currency ?? "IDR";

  return (
    <div className="space-y-5 pb-8 md:space-y-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="mb-2 -ml-2 gap-1.5 text-muted-foreground"
          render={<Link href="/debts" />}
        >
          <ArrowLeft className="size-4" />
          {t("debts.backToDebts")}
        </Button>
        <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
          {t("debts.historyPageTitle")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("debts.historyDesc")}
        </p>
      </div>

      {/* KPI + chart */}
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:col-span-2 lg:grid-cols-1">
          <div className="finora-surface p-3 sm:p-4">
            <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Layers className="size-4" />
            </div>
            <p className="text-[11px] text-muted-foreground sm:text-xs">
              {t("debts.historyKpiPaid")}
            </p>
            <p className="mt-1 text-sm font-semibold tabular-money sm:text-xl">
              {money(summary?.totalPaid ?? 0, currency)}
            </p>
          </div>
          <div className="finora-surface p-3 sm:p-4">
            <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-secondary/15 text-secondary">
              <CheckCircle2 className="size-4" />
            </div>
            <p className="text-[11px] text-muted-foreground sm:text-xs">
              {t("debts.historyKpiTx")}
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums sm:text-xl">
              {summary?.paymentCount ?? 0}
            </p>
          </div>
          <div className="finora-surface p-3 sm:p-4">
            <div className="mb-2 flex size-9 items-center justify-center rounded-xl bg-warning/15 text-warning">
              <Flag className="size-4" />
            </div>
            <p className="text-[11px] text-muted-foreground sm:text-xs">
              {t("debts.historyKpiClosed")}
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums sm:text-xl">
              {summary?.closedCount ?? 0}
            </p>
          </div>
        </div>

        <section className="finora-surface p-4 sm:p-5 lg:col-span-3">
          <h2 className="mb-3 font-heading text-base font-semibold">
            {t("debts.historyChartTitle")}
          </h2>
          <div className="h-[180px] md:h-[220px]">
            {chartData.some((d) => d.amount > 0) ? (
              <BudgetSpendBars
                data={chartData}
                currency={currency}
                locale={intlLocale}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                {t("debts.historyEmpty")}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-[14rem]">
          <ListFilter className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <select
            className="h-10 w-full appearance-none rounded-full border border-border bg-card pl-9 pr-8 text-sm"
            value={debtFilter}
            onChange={(e) => setDebtFilter(e.target.value)}
          >
            <option value="all">{t("debts.historyFilterAllDebts")}</option>
            {debtOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="relative flex-1 sm:max-w-[14rem]">
          <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <select
            className="h-10 w-full appearance-none rounded-full border border-border bg-card pl-9 pr-8 text-sm"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
          >
            <option value="all">{t("debts.historyFilterAllPeriods")}</option>
            {periodOptions.map((key) => (
              <option key={key} value={key}>
                {periodLabel(key)}
              </option>
            ))}
          </select>
        </div>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("debts.historySearch")}
            className="h-10 rounded-full pl-9"
          />
        </div>
      </div>

      {/* Month accordion */}
      {monthGroups.length === 0 ? (
        <div className="finora-surface flex min-h-28 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
          {t("debts.historyEmpty")}
        </div>
      ) : (
        <div className="space-y-3">
          {monthGroups.map((group) => {
            const totals = sumPaymentHistoryMonthTotals(group.items);
            const open = expanded[group.key] ?? false;
            const visible = open
              ? group.items
              : group.items.slice(0, PREVIEW_COUNT);
            const hidden = Math.max(0, group.items.length - PREVIEW_COUNT);

            return (
              <div key={group.key} className="finora-surface overflow-hidden">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left touch-manipulation sm:px-5"
                  onClick={() =>
                    setExpanded((prev) => ({
                      ...prev,
                      [group.key]: !open,
                    }))
                  }
                >
                  <div className="min-w-0">
                    <p className="font-semibold capitalize">{group.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {t("debts.historyPaymentCount", {
                        count: String(group.items.length),
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {t("debts.historyMonthTotal")}
                      </p>
                      {totals.map((row) => (
                        <p
                          key={row.currency}
                          className="text-sm font-semibold tabular-nums"
                        >
                          {money(row.total, row.currency as Currency)}
                        </p>
                      ))}
                    </div>
                    <ChevronDown
                      className={cn(
                        "size-4 text-muted-foreground transition-transform",
                        open && "rotate-180"
                      )}
                    />
                  </div>
                </button>

                <div className="space-y-1 border-t border-border/60 px-2 py-2 sm:px-3">
                  {visible.map((payment) => {
                    const visual = resolveDebtVisual(
                      payment.debtName,
                      payment.debtKind
                    );
                    const Icon = visual.icon;
                    return (
                      <button
                        key={payment._id}
                        type="button"
                        onClick={() => setDetail(payment)}
                        className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-muted/40 touch-manipulation"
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
                            {payment.title}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {t("debts.historyDebtLabel", {
                              name: payment.debtName,
                            })}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold tabular-nums">
                            {money(payment.amount, payment.currency)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDate(payment.date)}
                          </p>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                      </button>
                    );
                  })}
                  {!open && hidden > 0 ? (
                    <button
                      type="button"
                      className="w-full py-2 text-center text-xs font-medium text-primary"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpanded((prev) => ({
                          ...prev,
                          [group.key]: true,
                        }));
                      }}
                    >
                      {t("debts.historyShowMore", { count: String(hidden) })}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Closed debts strip */}
      {(data?.closedDebts.length ?? 0) > 0 ? (
        <section className="space-y-3">
          <h2 className="font-heading text-base font-semibold">
            {t("debts.historyClosedTitle")}
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {data!.closedDebts.map((debt) => (
              <button
                key={debt._id}
                type="button"
                className="finora-surface flex items-center justify-between gap-3 p-3 text-left touch-manipulation"
                onClick={() => setEditDebt(debt)}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{debt.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {debt.status === "PAID"
                      ? t("debts.statusPaid")
                      : t("debts.statusCancelled")}
                    {debt.lastPaidAt
                      ? ` · ${formatDate(debt.lastPaidAt)}`
                      : ""}
                  </p>
                </div>
                <Pencil className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Payment detail */}
      <Dialog
        open={detail != null}
        onOpenChange={(v) => {
          if (!v) setDetail(null);
        }}
      >
        <DialogContent className="max-w-md">
          {detail ? (
            <>
              <DialogHeader>
                <DialogTitle>{t("debts.historyDetailTitle")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                {(() => {
                  const visual = resolveDebtVisual(
                    detail.debtName,
                    detail.debtKind
                  );
                  const Icon = visual.icon;
                  const pct = debtProgressPct(
                    detail.debtOriginal,
                    detail.debtRemaining
                  );
                  return (
                    <>
                      <div className="flex items-start gap-3">
                        <span
                          className={cn(
                            "flex size-12 items-center justify-center rounded-2xl",
                            visual.bg,
                            visual.fg
                          )}
                        >
                          <Icon className="size-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{detail.title}</p>
                          <p className="text-sm text-muted-foreground">
                            {t("debts.historyDebtLabel", {
                              name: detail.debtName,
                            })}
                          </p>
                          <span className="mt-1 inline-flex rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                            {t("debts.payStatusPaid")}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-border bg-muted/20 px-4 py-3">
                        <p className="text-xs text-muted-foreground">
                          {t("debts.historyPaymentAmount")}
                        </p>
                        <p className="mt-1 text-2xl font-semibold tabular-money">
                          {money(detail.amount, detail.currency)}
                        </p>
                      </div>

                      <dl className="space-y-2 text-sm">
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">
                            {t("debts.historyPaymentDate")}
                          </dt>
                          <dd className="font-medium">
                            {formatDate(detail.date)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">
                            {t("debts.historySourceAccount")}
                          </dt>
                          <dd className="font-medium">{detail.accountName}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-muted-foreground">
                            {t("debts.historyRelatedDebt")}
                          </dt>
                          <dd>
                            <Link
                              href="/debts"
                              className="inline-flex items-center gap-1 font-medium text-primary"
                            >
                              {detail.debtName}
                              <ChevronRight className="size-3.5" />
                            </Link>
                          </dd>
                        </div>
                        {detail.transactionId ? (
                          <div className="flex items-center justify-between gap-3">
                            <dt className="text-muted-foreground">
                              {t("debts.historyLedgerTx")}
                            </dt>
                            <dd>
                              <Link
                                href="/transactions"
                                className="inline-flex items-center gap-1 font-medium text-primary"
                              >
                                {t("debts.historyViewTx")}
                                <ExternalLink className="size-3.5" />
                              </Link>
                            </dd>
                          </div>
                        ) : null}
                      </dl>

                      <div className="rounded-2xl border border-primary/25 bg-primary/5 p-3">
                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                          {t("debts.historyImpact")}
                        </p>
                        <div className="mb-1 flex justify-between text-xs">
                          <span>{t("debts.progressPaid")}</span>
                          <span className="tabular-nums text-primary">
                            {pct}%
                          </span>
                        </div>
                        <div className="mb-2 h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>
                            {t("debts.remaining")}:{" "}
                            <span className="font-medium text-foreground">
                              {money(detail.debtRemaining, detail.currency)}
                            </span>
                          </span>
                          {detail.debtMonthly != null ? (
                            <span>
                              {t("debts.monthlyInstallment")}:{" "}
                              <span className="font-medium text-foreground">
                                {money(detail.debtMonthly, detail.currency)}
                              </span>
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Edit closed debt */}
      <Dialog
        open={editDebt != null}
        onOpenChange={(v) => {
          if (!v) setEditDebt(null);
        }}
      >
        <DialogContent>
          {editDebt ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t("debts.editDebt", { name: editDebt.name })}
                </DialogTitle>
              </DialogHeader>
              <form
                key={editDebt._id + editDebt.status + editDebt.name}
                className="space-y-3"
                onSubmit={(e) => onEditClosed(e, editDebt)}
              >
                <div className="space-y-2">
                  <Label>{t("common.name")}</Label>
                  <Input name="name" required defaultValue={editDebt.name} />
                </div>
                <div className="space-y-2">
                  <Label>{t("common.status")}</Label>
                  <select
                    name="status"
                    className="flex h-9 w-full rounded-md border px-3 text-sm"
                    defaultValue={editDebt.status}
                  >
                    <option value="ACTIVE">{t("debts.statusActive")}</option>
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
                  {savingEdit ? t("common.saving") : t("debts.saveChanges")}
                </Button>
              </form>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
