"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Info,
  MessageCircle,
} from "lucide-react";
import { api } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { formatMoney } from "@/lib/money";
import { formatChangePct } from "@/lib/financial/change-pct";
import { COMPOSITION_COLORS } from "@/lib/cash-flow-insights";
import { buildWeeklyInsights } from "@/lib/weekly-report-insights";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  GoldPanel,
  GoldUnlockTitle,
  isGoldUnlocked,
} from "@/components/reports/gold-panel";

const WeeklyTrendBars = dynamic(
  () =>
    import("@/components/charts/weekly-trend-bars").then(
      (m) => m.WeeklyTrendBars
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

type OverSignal = "PACE_OVER" | "PACE_WARN" | "WOW";

type CategoryRow = {
  categoryId: string;
  categoryName: string;
  weekAmount: number;
  prevWeekAmount: number;
  wowChangePercent: number | null;
  weeklyAllotment: number | null;
  paceUtilization: number | null;
  signals: OverSignal[];
  cuttable: boolean;
  topItems: Array<{ label: string; amount: number }>;
};

type WeeklyReview = {
  offset: number;
  label: string;
  expenses: number;
  prevExpenses: number;
  expenseChangePercent: number | null;
  topCategories: Array<{
    categoryId: string;
    categoryName: string;
    amount: number;
    topItems: Array<{ label: string; amount: number }>;
  }>;
  categories: CategoryRow[];
  overCategories: CategoryRow[];
  advice: Array<{
    categoryId: string | null;
    categoryName: string;
    message: string;
    dailyCap: number | null;
    suggestedWeeklyAmount: number | null;
    priority: "HIGH" | "MEDIUM" | "LOW";
  }>;
  currency: Currency;
  daysLeftInMonth: number;
  remainingDaysRange: string | null;
  budgetPacePercent: number | null;
  weekTrend: Array<{
    offset: number;
    label: string;
    shortLabel: string;
    expenses: number;
  }>;
};

export default function WeeklyReviewPage() {
  const { t, intlLocale } = useI18n();
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<WeeklyReview | null>(null);
  const [loading, setLoading] = useState(false);
  const { pending: sending, begin: beginSend, end: endSend } = useSubmitLock();
  const {
    pending: applyingBudgets,
    begin: beginApply,
    end: endApply,
  } = useSubmitLock();
  const [goldOpen, setGoldOpen] = useState(false);

  useEffect(() => {
    setGoldOpen(isGoldUnlocked());
  }, []);

  useEffect(() => {
    setLoading(true);
    api<WeeklyReview>(`/api/reports/weekly?offset=${offset}`)
      .then(setData)
      .catch((e) =>
        toast.error(e instanceof Error ? e.message : t("common.failed"))
      )
      .finally(() => setLoading(false));
  }, [offset, t]);

  const currency = data?.currency ?? "IDR";

  const donutData = useMemo(() => {
    if (!data) return [];
    const ranked = [...(data.categories ?? [])]
      .filter((r) => r.weekAmount > 0)
      .sort((a, b) => b.weekAmount - a.weekAmount);
    const top = ranked.slice(0, 3);
    const rest = ranked.slice(3).reduce((s, r) => s + r.weekAmount, 0);
    const rows = top.map((r, i) => ({
      name: r.categoryName,
      value: r.weekAmount,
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

  const categoryRows = useMemo(() => {
    if (!data) return [];
    return [...(data.categories ?? [])]
      .filter((r) => r.weekAmount > 0)
      .sort((a, b) => b.weekAmount - a.weekAmount);
  }, [data]);

  const insights = useMemo(() => {
    if (!data) return [];
    const top = categoryRows[0];
    const share =
      top && data.expenses > 0
        ? (top.weekAmount / data.expenses) * 100
        : null;
    return buildWeeklyInsights({
      expenseChangePercent: data.expenseChangePercent,
      expenses: data.expenses,
      overCount: data.overCategories.length,
      topCategoryName: top?.categoryName ?? null,
      topCategoryShare: share,
      budgetPacePercent: data.budgetPacePercent,
    });
  }, [data, categoryRows]);

  const trendData = useMemo(() => {
    if (!data) return [];
    return data.weekTrend.map((row) => ({
      ...row,
      selected: row.offset === data.offset,
    }));
  }, [data]);

  function money(amount: number) {
    return formatMoney(amount, currency, intlLocale);
  }

  async function sendToWhatsApp() {
    if (sending) return;
    if (!beginSend()) return;
    try {
      await api("/api/reports/weekly/send", {
        method: "POST",
        body: JSON.stringify({ offset }),
      });
      toast.success(t("reports.weeklySentWa"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("common.failed")
      );
    } finally {
      endSend();
    }
  }

  async function applyBudgetsFromWeekly() {
    if (!data) return;
    const caps = data.advice.filter(
      (a) => a.suggestedWeeklyAmount != null && a.suggestedWeeklyAmount >= 0
    );
    if (caps.length === 0) {
      toast.error(t("reports.weeklyApplyEmpty"));
      return;
    }
    const preview = caps
      .slice(0, 8)
      .map(
        (a) =>
          `• ${a.categoryName}: ${formatMoney(a.suggestedWeeklyAmount!, currency, intlLocale)}`
      )
      .join("\n");
    const confirmed = window.confirm(
      `${t("reports.weeklyApplyConfirm")}\n\n${preview}`
    );
    if (!confirmed) return;
    if (applyingBudgets) return;
    if (!beginApply()) return;

    try {
      const result = await api<{ applied: unknown[] }>(
        "/api/budgets/sync-from-weekly",
        {
          method: "POST",
          body: JSON.stringify({ offset }),
        }
      );
      toast.success(
        t("reports.weeklyBudgetsApplied", {
          count: String(result.applied.length),
        })
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("common.failed")
      );
    } finally {
      endApply();
    }
  }

  function severityIcon(severity: string) {
    if (severity === "critical" || severity === "high")
      return <AlertTriangle className="size-4 text-destructive" />;
    if (severity === "watch")
      return <AlertTriangle className="size-4 text-warning" />;
    if (severity === "info")
      return <CheckCircle2 className="size-4 text-primary" />;
    return <Info className="size-4 text-muted-foreground" />;
  }

  const wow = data?.expenseChangePercent ?? null;
  const wowDown = wow != null && wow < 0;

  return (
    <div className="space-y-5 pb-8 md:space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          <GoldUnlockTitle
            unlocked={goldOpen}
            onUnlock={() => {
              setGoldOpen(true);
              toast.success(t("reports.goldUnlocked"));
            }}
          >
            <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
              {t("reports.weeklyTitle")}
            </h1>
          </GoldUnlockTitle>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("reports.weeklySubtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="gap-1.5 rounded-full"
            disabled={sending || !data}
            onClick={() => void sendToWhatsApp()}
          >
            <MessageCircle className="size-4" />
            {sending ? t("reports.weeklySending") : t("reports.weeklySendWa")}
          </Button>
          <Button
            type="button"
            className="rounded-full"
            disabled={applyingBudgets || !data}
            onClick={() => void applyBudgetsFromWeekly()}
          >
            {applyingBudgets
              ? t("reports.weeklyApplyingBudgets")
              : t("reports.weeklyApplyBudgets")}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-full border border-border bg-card p-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 rounded-full"
            disabled={offset <= -52}
            onClick={() => setOffset((o) => o - 1)}
            aria-label={t("reports.weeklyPrev")}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <span className="min-w-[10rem] text-center text-sm font-medium tabular-nums">
            {data?.label ?? "…"}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 rounded-full"
            disabled={offset >= 0}
            onClick={() => setOffset((o) => Math.min(0, o + 1))}
            aria-label={t("reports.weeklyNext")}
          >
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>

      {goldOpen ? <GoldPanel /> : null}

      {loading && !data ? (
        <p className="text-sm text-muted-foreground">
          {t("reports.weeklyLoading")}
        </p>
      ) : null}

      {data ? (
        <>
          {/* KPI */}
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="finora-surface p-4">
              <p className="text-xs text-muted-foreground">
                {t("reports.weeklyKpiSpend")}
              </p>
              <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
                {money(data.expenses)}
              </p>
              <p
                className={cn(
                  "mt-1 inline-flex items-center gap-1 text-xs",
                  wow == null
                    ? "text-muted-foreground"
                    : wowDown
                      ? "text-primary"
                      : "text-destructive"
                )}
              >
                {wow != null ? (
                  wowDown ? (
                    <ArrowDownRight className="size-3.5" />
                  ) : (
                    <ArrowUpRight className="size-3.5" />
                  )
                ) : null}
                {wow == null
                  ? t("reports.weeklyVsLastNew")
                  : t("reports.weeklyVsLast", {
                      change: formatChangePct(wow),
                    })}
              </p>
            </div>
            <div className="finora-surface p-4">
              <p className="text-xs text-muted-foreground">
                {t("reports.weeklyKpiPace")}
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums tracking-tight md:text-2xl">
                {data.budgetPacePercent == null
                  ? "—"
                  : `${Math.round(data.budgetPacePercent * 10) / 10}%`}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("reports.weeklyKpiPaceHint")}
              </p>
            </div>
            <div className="finora-surface p-4">
              <p className="text-xs text-muted-foreground">
                {t("reports.weeklyKpiWatch")}
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums tracking-tight md:text-2xl">
                {data.overCategories.length}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.overCategories.length === 0
                  ? t("reports.weeklyOverEmpty")
                  : t("reports.weeklyOverCount")}
              </p>
            </div>
            <div className="finora-surface border-primary/30 bg-primary/10 p-4">
              <p className="text-xs text-muted-foreground">
                {t("reports.weeklyKpiDaysLeft")}
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums tracking-tight md:text-2xl">
                {t("reports.weeklyDaysLeftShort", {
                  days: data.daysLeftInMonth,
                })}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.remainingDaysRange ?? "—"}
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid gap-4 lg:grid-cols-5">
            <section className="finora-surface p-4 sm:p-5 lg:col-span-3">
              <h2 className="mb-3 font-heading text-base font-semibold md:text-lg">
                {t("reports.weeklyTrendTitle")}
              </h2>
              <div className="h-[220px] md:h-[260px]">
                <WeeklyTrendBars
                  data={trendData}
                  currency={currency}
                  intlLocale={intlLocale}
                  onSelectOffset={(next) => {
                    if (next <= 0 && next >= -52) setOffset(next);
                  }}
                />
              </div>
            </section>
            <section className="finora-surface p-4 sm:p-5 lg:col-span-2">
              <h2 className="mb-3 font-heading text-base font-semibold md:text-lg">
                {t("reports.weeklyCompositionTitle")}
              </h2>
              <div className="h-[180px]">
                <AnalyticsSpendDonut
                  data={donutData}
                  currency={currency}
                  intlLocale={intlLocale}
                  centerLabel={t("reports.weeklyKpiSpend")}
                  total={data.expenses}
                />
              </div>
              <ul className="mt-3 space-y-1.5">
                {donutData.map((row) => {
                  const share =
                    data.expenses > 0
                      ? (row.value / data.expenses) * 100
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
                        {Math.round(share * 10) / 10}% · {money(row.value)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {/* Category + insights */}
          <div className="grid gap-4 lg:grid-cols-5">
            <section className="finora-surface p-4 sm:p-5 lg:col-span-3">
              <h2 className="mb-3 font-heading text-base font-semibold md:text-lg">
                {t("reports.weeklyCategoryTitle")}
              </h2>
              {categoryRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("reports.weeklyNoSpend")}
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
                          {t("reports.weeklySpent")}
                        </th>
                        <th className="pb-2 font-medium">
                          {t("reports.weeklyWowShort")}
                        </th>
                        <th className="pb-2 font-medium">
                          {t("reports.share")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {categoryRows.slice(0, 10).map((row, idx) => {
                        const share =
                          data.expenses > 0
                            ? (row.weekAmount / data.expenses) * 100
                            : 0;
                        const color =
                          COMPOSITION_COLORS[idx % COMPOSITION_COLORS.length];
                        const delta = row.wowChangePercent;
                        return (
                          <tr
                            key={row.categoryId}
                            className="border-b border-border/50 last:border-0"
                          >
                            <td className="py-2.5 font-medium">
                              {row.categoryName}
                              {row.signals.length > 0 ? (
                                <span className="ml-2 rounded-full bg-warning/15 px-1.5 py-0.5 text-[10px] text-warning">
                                  {t("reports.weeklyWatchBadge")}
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2.5 tabular-nums">
                              {money(row.weekAmount)}
                            </td>
                            <td
                              className={cn(
                                "py-2.5 tabular-nums",
                                delta == null
                                  ? "text-muted-foreground"
                                  : delta > 0
                                    ? "text-destructive"
                                    : "text-primary"
                              )}
                            >
                              {formatChangePct(delta)}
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

            <section className="finora-surface p-4 sm:p-5 lg:col-span-2">
              <h2 className="mb-3 font-heading text-base font-semibold md:text-lg">
                {t("reports.weeklyInsightsTitle")}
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
            </section>
          </div>

          {/* Recommendations */}
          <section className="finora-surface p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-heading text-base font-semibold md:text-lg">
                  {t("reports.weeklyAdviceTitle")}
                </h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {t("reports.weeklyAdviceDesc")}
                </p>
              </div>
            </div>
            {data.advice.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("reports.weeklyAdviceEmpty")}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {data.advice.map((a, i) => (
                  <li
                    key={`${a.categoryId ?? "gen"}-${i}`}
                    className={cn(
                      "rounded-xl border border-border/70 bg-[#0f1915] px-3 py-2.5 text-sm",
                      a.priority === "HIGH" && "border-destructive/40",
                      a.priority === "MEDIUM" && "border-warning/40"
                    )}
                  >
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          a.priority === "HIGH"
                            ? "destructive"
                            : a.priority === "MEDIUM"
                              ? "secondary"
                              : "outline"
                        }
                      >
                        {a.priority}
                      </Badge>
                      <span className="font-medium">{a.categoryName}</span>
                      {a.suggestedWeeklyAmount != null ? (
                        <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
                          {money(a.suggestedWeeklyAmount)}
                          {t("reports.weeklyCapSuffix")}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-muted-foreground">{a.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : !loading ? (
        <div className="finora-surface flex min-h-28 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
          {t("reports.loadFailed")}
        </div>
      ) : null}
    </div>
  );
}
