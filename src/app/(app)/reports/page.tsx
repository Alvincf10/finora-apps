"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Download,
  Info,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/client-api";
import { formatMoney } from "@/lib/money";
import {
  buildCashFlowInsights,
  COMPOSITION_COLORS,
  consecutiveNegativeNets,
  pctChange,
} from "@/lib/cash-flow-insights";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const AnalyticsCashFlowChart = dynamic(
  () =>
    import("@/components/charts/analytics-bars").then(
      (m) => m.AnalyticsCashFlowChart
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-full animate-pulse rounded-xl bg-muted/60" />
    ),
  }
);

const AnalyticsSpendDonut = dynamic(
  () =>
    import("@/components/charts/analytics-bars").then(
      (m) => m.AnalyticsSpendDonut
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-full animate-pulse rounded-xl bg-muted/60" />
    ),
  }
);

type Profile = {
  averageMonthlyIncome: number;
  averageMonthlyExpense: number;
  averageMonthlySavings: number;
  averageSavingsRate: number;
  averageDebtPayment: number;
  incomeStability: string;
  expenseStability: string;
  currency: Currency;
};

type SpendingRow = {
  categoryId: string;
  categoryName: string;
  currentAmount: number;
  average3m: number;
  average6m: number;
  percentageChange: number;
  trend: string;
  projectedMonthly: number;
  anomaly: { threshold: number; reason: string } | null;
  classification: string;
  nature: string;
  currency: Currency;
};

type CashFlowRow = {
  label: string;
  income: number;
  expense: number;
  net: number;
  year?: number;
  month?: number;
};

type AnalyticsData = {
  profile: Profile;
  spending: SpendingRow[];
  cashFlow: CashFlowRow[];
  period: { year: number; month: number };
  months: number;
  cycleLabel?: string;
};

function shiftMonth(year: number, month: number, delta: number) {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export default function ReportsPage() {
  const { t, intlLocale } = useI18n();
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [months, setMonths] = useState<3 | 6 | 12>(6);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    const periodQs =
      year != null && month != null ? `year=${year}&month=${month}&` : "";
    api<AnalyticsData>(`/api/analytics?${periodQs}months=${months}`)
      .then((payload) => {
        setData(payload);
        if (year == null && payload.period) {
          setYear(payload.period.year);
          setMonth(payload.period.month);
        }
      })
      .catch((e) =>
        toast.error(e instanceof Error ? e.message : t("common.failed"))
      )
      .finally(() => setLoading(false));
  }, [year, month, months, t]);

  const currency = data?.profile.currency ?? "IDR";

  const currentFlow = useMemo(() => {
    if (!data?.cashFlow.length) {
      return { income: 0, expense: 0, net: 0, label: "" };
    }
    const match =
      year != null && month != null
        ? data.cashFlow.find((r) => r.year === year && r.month === month)
        : null;
    return match ?? data.cashFlow[data.cashFlow.length - 1];
  }, [data, year, month]);

  const histAvg = useMemo(() => {
    if (!data?.cashFlow.length) {
      return { income: 0, expense: 0, net: 0 };
    }
    const prior = data.cashFlow.slice(0, -1);
    const base = prior.length > 0 ? prior : data.cashFlow;
    const n = base.length;
    return {
      income: Math.round(base.reduce((s, r) => s + r.income, 0) / n),
      expense: Math.round(base.reduce((s, r) => s + r.expense, 0) / n),
      net: Math.round(base.reduce((s, r) => s + r.net, 0) / n),
    };
  }, [data]);

  const incomeDelta = pctChange(currentFlow.income, histAvg.income);
  const expenseDelta = pctChange(currentFlow.expense, histAvg.expense);
  const netDelta = pctChange(currentFlow.net, histAvg.net);

  const totalExpenseCats = useMemo(
    () => (data?.spending ?? []).reduce((s, r) => s + r.currentAmount, 0),
    [data]
  );

  const donutData = useMemo(() => {
    if (!data) return [];
    const ranked = [...data.spending]
      .filter((r) => r.currentAmount > 0)
      .sort((a, b) => b.currentAmount - a.currentAmount);
    const top = ranked.slice(0, 4);
    const rest = ranked.slice(4).reduce((s, r) => s + r.currentAmount, 0);
    const rows = top.map((r, i) => ({
      name: r.categoryName,
      value: r.currentAmount,
      color: COMPOSITION_COLORS[i % COMPOSITION_COLORS.length],
    }));
    if (rest > 0) {
      rows.push({
        name: t("reports.otherCategories"),
        value: rest,
        color: COMPOSITION_COLORS[4],
      });
    }
    return rows;
  }, [data, t]);

  const rankedSpending = useMemo(() => {
    if (!data) return [];
    return [...data.spending].sort((a, b) => b.currentAmount - a.currentAmount);
  }, [data]);

  const cashFlowChart = useMemo(() => {
    if (!data) return [];
    return data.cashFlow.map((row) => ({
      ...row,
      short:
        row.label.length > 14 ? `${row.label.slice(0, 12)}…` : row.label,
    }));
  }, [data]);

  const insights = useMemo(() => {
    if (!data) return [];
    const top = rankedSpending[0];
    const share =
      top && totalExpenseCats > 0
        ? (top.currentAmount / totalExpenseCats) * 100
        : null;
    return buildCashFlowInsights({
      months,
      income: currentFlow.income,
      expense: currentFlow.expense,
      net: currentFlow.net,
      avgIncome: histAvg.income,
      avgExpense: histAvg.expense,
      avgNet: histAvg.net,
      consecutiveNegative: consecutiveNegativeNets(
        data.cashFlow.map((r) => r.net)
      ),
      topCategoryName: top?.categoryName ?? null,
      topCategoryShare: share,
      expenseVsAvgPct: expenseDelta,
    });
  }, [
    data,
    months,
    currentFlow,
    histAvg,
    rankedSpending,
    totalExpenseCats,
    expenseDelta,
  ]);

  const monthLabel =
    year != null && month != null
      ? new Date(year, month - 1, 1).toLocaleDateString(intlLocale, {
          month: "long",
          year: "numeric",
        })
      : "…";

  function money(amount: number) {
    return formatMoney(amount, currency, intlLocale);
  }

  function deltaLabel(pct: number | null) {
    if (pct == null) return "—";
    const sign = pct > 0 ? "+" : "";
    return t("reports.vsHistory", {
      pct: `${sign}${Math.round(pct * 10) / 10}`,
      months,
    });
  }

  function exportCsv() {
    if (!data) return;
    const lines = [
      ["section", "name", "amount", "currency"].join(","),
      ["kpi", "income", String(currentFlow.income), currency].join(","),
      ["kpi", "expense", String(currentFlow.expense), currency].join(","),
      ["kpi", "net", String(currentFlow.net), currency].join(","),
      [
        "kpi",
        "obligations",
        String(data.profile.averageDebtPayment),
        currency,
      ].join(","),
      ...rankedSpending.map((r) =>
        ["category", r.categoryName, String(r.currentAmount), r.currency].join(
          ","
        )
      ),
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finora-cashflow-${year ?? "na"}-${month ?? "na"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function severityIcon(severity: string) {
    if (severity === "warning" || severity === "critical")
      return <AlertTriangle className="size-4 text-warning" />;
    if (severity === "attention")
      return <AlertTriangle className="size-4 text-destructive" />;
    if (severity === "info")
      return <Info className="size-4 text-muted-foreground" />;
    return <CheckCircle2 className="size-4 text-primary" />;
  }

  return (
    <div className="space-y-5 pb-8 md:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            {t("reports.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("reports.subtitle")}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="gap-1.5 rounded-full"
          onClick={exportCsv}
          disabled={!data}
        >
          <Download className="size-4" />
          {t("reports.export")}
        </Button>
      </div>

      {/* Period controls */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground">
          {t("reports.periodMonthly")}
        </span>
        <div className="flex items-center gap-1 rounded-full border border-border bg-card p-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8 rounded-full"
            disabled={year == null || month == null}
            onClick={() => {
              if (year == null || month == null) return;
              const next = shiftMonth(year, month, -1);
              setYear(next.year);
              setMonth(next.month);
            }}
            aria-label={t("common.previous")}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <span className="min-w-[9rem] text-center text-sm font-medium capitalize">
            {monthLabel}
          </span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8 rounded-full"
            disabled={year == null || month == null}
            onClick={() => {
              if (year == null || month == null) return;
              const next = shiftMonth(year, month, 1);
              setYear(next.year);
              setMonth(next.month);
            }}
            aria-label={t("common.next")}
          >
            <ArrowRight className="size-4" />
          </Button>
        </div>
        <div className="flex rounded-full border border-border bg-card p-0.5">
          {([3, 6, 12] as const).map((m) => (
            <Button
              key={m}
              type="button"
              size="sm"
              variant={months === m ? "default" : "ghost"}
              className="h-8 rounded-full px-3"
              onClick={() => setMonths(m)}
            >
              {m}m
            </Button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <p className="text-sm text-muted-foreground">{t("reports.loading")}</p>
      ) : null}

      {data ? (
        <>
          {/* KPI */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="finora-surface p-4">
              <p className="text-xs text-muted-foreground">
                {t("reports.kpiIncome")}
              </p>
              <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
                {money(currentFlow.income)}
              </p>
              <p
                className={cn(
                  "mt-1 text-xs",
                  (incomeDelta ?? 0) >= 0 ? "text-primary" : "text-destructive"
                )}
              >
                {deltaLabel(incomeDelta)}
              </p>
            </div>
            <div className="finora-surface p-4">
              <p className="text-xs text-muted-foreground">
                {t("reports.kpiExpense")}
              </p>
              <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
                {money(currentFlow.expense)}
              </p>
              <p
                className={cn(
                  "mt-1 text-xs",
                  (expenseDelta ?? 0) > 0 ? "text-destructive" : "text-primary"
                )}
              >
                {deltaLabel(expenseDelta)}
              </p>
            </div>
            <div className="finora-surface p-4">
              <p className="text-xs text-muted-foreground">
                {t("reports.kpiNet")}
              </p>
              <p
                className={cn(
                  "mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl",
                  currentFlow.net < 0 ? "text-destructive" : "text-primary"
                )}
              >
                {money(currentFlow.net)}
              </p>
              <p
                className={cn(
                  "mt-1 text-xs",
                  (netDelta ?? 0) >= 0 ? "text-primary" : "text-destructive"
                )}
              >
                {deltaLabel(netDelta)}
              </p>
            </div>
            <div className="finora-surface border-primary/30 bg-primary/10 p-4">
              <div className="mb-1 flex size-8 items-center justify-center rounded-lg bg-primary/20 text-primary">
                <Wallet className="size-4" />
              </div>
              <p className="text-xs text-muted-foreground">
                {t("reports.kpiObligations")}
              </p>
              <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
                {money(data.profile.averageDebtPayment)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.cycleLabel ?? currentFlow.label}
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid gap-4 lg:grid-cols-5">
            <section className="finora-surface p-4 sm:p-5 lg:col-span-3">
              <h2 className="mb-3 font-heading text-base font-semibold md:text-lg">
                {t("reports.trendTitle")}
              </h2>
              <div className="h-[240px] md:h-[280px]">
                <AnalyticsCashFlowChart
                  data={cashFlowChart}
                  currency={currency}
                  intlLocale={intlLocale}
                  incomeLabel={t("reports.income")}
                  expenseLabel={t("reports.expense")}
                  netLabel={t("reports.net")}
                />
              </div>
            </section>
            <section className="finora-surface p-4 sm:p-5 lg:col-span-2">
              <h2 className="mb-3 font-heading text-base font-semibold md:text-lg">
                {t("reports.compositionTitle")}
              </h2>
              <div className="h-[200px]">
                <AnalyticsSpendDonut
                  data={donutData}
                  currency={currency}
                  intlLocale={intlLocale}
                  centerLabel={t("reports.kpiExpense")}
                  total={totalExpenseCats}
                />
              </div>
              <ul className="mt-3 space-y-1.5">
                {donutData.map((row) => {
                  const share =
                    totalExpenseCats > 0
                      ? (row.value / totalExpenseCats) * 100
                      : 0;
                  return (
                    <li
                      key={row.name}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ background: row.color }}
                        />
                        <span className="truncate">{row.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {Math.round(share * 10) / 10}%
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {/* Insights + categories */}
          <div className="grid gap-4 lg:grid-cols-5">
            <section className="finora-surface p-4 sm:p-5 lg:col-span-2">
              <h2 className="mb-3 font-heading text-base font-semibold md:text-lg">
                {t("reports.insightsTitle")}
              </h2>
              <ul className="space-y-3">
                {insights.map((insight) => (
                  <li key={insight.id} className="flex gap-2.5 text-sm">
                    <span className="mt-0.5 shrink-0">
                      {severityIcon(insight.severity)}
                    </span>
                    <span>
                      {t(
                        insight.titleKey,
                        insight.params as Record<string, string | number>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href="/insights"
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                {t("reports.openInsights")}
                <ChevronRight className="size-4" />
              </Link>
            </section>

            <section className="finora-surface p-4 sm:p-5 lg:col-span-3">
              <h2 className="mb-3 font-heading text-base font-semibold md:text-lg">
                {t("reports.categorySummaryTitle")}
              </h2>
              {rankedSpending.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("reports.noSpending")}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[28rem] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs text-muted-foreground">
                        <th className="pb-2 font-medium">
                          {t("common.category")}
                        </th>
                        <th className="pb-2 font-medium">
                          {t("reports.expense")}
                        </th>
                        <th className="pb-2 font-medium">
                          {t("reports.vsAvg", { months })}
                        </th>
                        <th className="pb-2 font-medium">
                          {t("reports.share")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rankedSpending.slice(0, 8).map((row, idx) => {
                        const avg =
                          months >= 6 ? row.average6m : row.average3m;
                        const delta = pctChange(row.currentAmount, avg);
                        const share =
                          totalExpenseCats > 0
                            ? (row.currentAmount / totalExpenseCats) * 100
                            : 0;
                        const color =
                          COMPOSITION_COLORS[idx % COMPOSITION_COLORS.length];
                        return (
                          <tr
                            key={row.categoryId}
                            className="border-b border-border/50 last:border-0"
                          >
                            <td className="py-2.5 font-medium">
                              {row.categoryName}
                              {row.anomaly ? (
                                <span className="ml-2 rounded-full bg-destructive/15 px-1.5 py-0.5 text-[10px] text-destructive">
                                  {t("reports.anomaly")}
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2.5 tabular-nums">
                              {money(row.currentAmount)}
                            </td>
                            <td
                              className={cn(
                                "py-2.5 tabular-nums",
                                (delta ?? 0) > 0
                                  ? "text-destructive"
                                  : "text-primary"
                              )}
                            >
                              {delta == null
                                ? "—"
                                : `${delta > 0 ? "+" : ""}${Math.round(delta * 10) / 10}%`}
                            </td>
                            <td className="py-2.5">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:w-24">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.min(share, 100)}%`,
                                      background: color,
                                    }}
                                  />
                                </div>
                                <span className="text-xs tabular-nums text-muted-foreground">
                                  {Math.round(share * 10) / 10}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      ) : !loading ? (
        <div className="finora-surface flex min-h-28 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
          {t("reports.loadFailed")}
        </div>
      ) : null}
    </div>
  );
}
