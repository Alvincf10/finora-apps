import { PaydayAllocation } from "@/models/PaydayAllocation";
import { getFinancialHealth } from "@/lib/financial/metrics/financial-health";
import { getHorizonCashFlowForecast } from "@/lib/financial/forecast/cash-flow-forecast-service";
import { getActionCenter } from "@/lib/financial/recommendations/action-center";
import { evaluateWealthLadder } from "@/lib/financial/wealth-ladder";
import { getCashFlowSeries } from "@/lib/financial/summary";
import { getUserPaydayDay, periodFromDate } from "@/lib/financial/pay-cycle";
import { sumCashAllocated } from "@/lib/financial/payday-leftover";
import type { Period } from "@/lib/financial/phase2-types";

type EnvelopeKind =
  | "CC_STATEMENT"
  | "DEBT"
  | "FIXED"
  | "CASH_BUFFER"
  | "CC_SPEND_CAP"
  | "LIVING"
  | "GOALS"
  | "OTHER";

const WATERFALL_BUCKETS = [
  { key: "debt_cc", kinds: ["DEBT", "CC_STATEMENT"] as const, label: "Hutang/CC" },
  { key: "fixed", kinds: ["FIXED"] as const, label: "Fixed Cost" },
  { key: "buffer", kinds: ["CASH_BUFFER"] as const, label: "Cash Buffer" },
  {
    key: "living",
    kinds: ["LIVING", "CC_SPEND_CAP"] as const,
    label: "Living & Fun",
  },
  { key: "goals", kinds: ["GOALS"] as const, label: "Goals" },
  { key: "other", kinds: ["OTHER"] as const, label: "Lainnya" },
] as const;

function sumEnvelopeBuckets(
  envelopes: Array<{ kind?: string; amount?: number }>
) {
  const byKind = new Map<string, number>();
  for (const e of envelopes) {
    const kind = e.kind ?? "OTHER";
    byKind.set(kind, (byKind.get(kind) ?? 0) + (e.amount ?? 0));
  }
  return WATERFALL_BUCKETS.map((bucket) => {
    const amount = bucket.kinds.reduce(
      (sum, kind) => sum + (byKind.get(kind) ?? 0),
      0
    );
    return { key: bucket.key, label: bucket.label, amount };
  }).filter((b) => b.amount > 0);
}

/**
 * Financial Command Center composition (FR-07).
 * Read-mostly: action center may generate insights if none exist for the period.
 */
export async function getCommandCenter(userId: string, period?: Period) {
  const paydayDay = await getUserPaydayDay(userId);
  const resolvedPeriod = period ?? periodFromDate(paydayDay, new Date());

  const [health, forecast, actions, roadmap, series, allocation] =
    await Promise.all([
      getFinancialHealth(userId, resolvedPeriod),
      getHorizonCashFlowForecast(userId, 30),
      getActionCenter(userId, {
        searchParams: new URLSearchParams({
          year: String(resolvedPeriod.year),
          month: String(resolvedPeriod.month),
        }),
      }),
      evaluateWealthLadder(userId, resolvedPeriod),
      getCashFlowSeries(userId, 2),
      PaydayAllocation.findOne({
        userId,
        status: { $in: ["ACTIVE", "DRAFT"] },
      })
        .sort({ status: 1, cycleStart: -1 })
        .lean(),
    ]);

  const prev = series.length >= 2 ? series[0] : null;
  const curr = series.length >= 1 ? series[series.length - 1] : null;
  const periodChange =
    prev && curr
      ? {
          previousLabel: prev.label,
          currentLabel: curr.label,
          incomeDelta: curr.income - prev.income,
          expenseDelta: curr.expense - prev.expense,
          netDelta: curr.net - prev.net,
          currency: curr.currency ?? health.currency,
        }
      : null;

  const allocated =
    allocation != null
      ? sumCashAllocated(
          (allocation.envelopes ?? []).map(
            (e: { kind?: string; amount?: number }) => ({
              kind: e.kind ?? "OTHER",
              amount: e.amount ?? 0,
            })
          )
        )
      : null;

  const topActions = actions.actions.slice(0, 5);
  const focusStep = roadmap.steps.find(
    (s) => s.status === "FOCUS" || s.status === "UNKNOWN"
  );
  const envelopes = (allocation?.envelopes ?? []) as Array<{
    kind?: EnvelopeKind | string;
    amount?: number;
  }>;

  return {
    period: resolvedPeriod,
    health: {
      currency: health.currency,
      income: health.income.value,
      expense: health.expense.value,
      netCashFlow: health.netCashFlow.value,
      savingsRate: health.savingsRate.value,
      savingsRateAvailable: health.savingsRate.available,
      totalAssets: health.totalAssets.value,
      liquidAssets: health.liquidAssets.value,
      netWorth: health.netWorth.value,
      totalLiabilities: health.totalLiabilities.value,
      debtRatio: health.debtRatio.value,
      debtRatioAvailable: health.debtRatio.available,
      emergencyCoverageMonths: health.emergencyCoverageMonths.value,
      quality: health.quality,
      rulesVersion: health.rulesVersion,
      cycleLabel: health.period.label,
      cycleStart: health.period.start ?? null,
      cycleEnd: health.period.end ?? null,
    },
    forecast: {
      horizonDays: forecast.horizonDays,
      startingBalance: forecast.startingBalance,
      endingBalance: forecast.endingBalance,
      lowestBalance: forecast.lowestBalance,
      shortfallCount: forecast.shortfalls.length,
      nextShortfall: forecast.shortfalls[0] ?? null,
      incomeClass: forecast.incomeClass,
      assumptions: forecast.assumptions.slice(0, 3),
      rulesVersion: forecast.rulesVersion,
    },
    actions: {
      counts: actions.counts,
      top: topActions.map((a) => ({
        id: a.id,
        issueKey: a.issueKey,
        source: a.source,
        type: a.type,
        priority: a.priority,
        title: a.title,
        message: a.message,
        href: a.href,
      })),
    },
    roadmap: {
      currentStep: roadmap.currentStep,
      progressPercent: roadmap.progressPercent,
      completedCount: roadmap.completedCount,
      applicableSteps: roadmap.applicableSteps,
      totalSteps: roadmap.totalSteps,
      focusTitle: focusStep?.title ?? null,
      focusProgress: focusStep?.progress ?? null,
      focusGapRemaining: focusStep?.provenance?.gapRemaining ?? null,
      focusGapUnit: focusStep?.provenance?.gapUnit ?? null,
      focusProgressMeta: focusStep?.progressMeta ?? null,
      starterGoalMissing: roadmap.starterGoalMissing,
      ruleVersion: roadmap.ruleVersion,
    },
    payday: allocation
      ? {
          status: allocation.status,
          currency: allocation.currency,
          salary: allocation.salary,
          startingCash: allocation.startingCash,
          allocated,
          remaining:
            (allocation.salary ?? 0) +
            (allocation.startingCash ?? 0) -
            (allocated ?? 0),
          envelopeCount: allocation.envelopes?.length ?? 0,
          buckets: sumEnvelopeBuckets(envelopes),
          cycleStart: allocation.cycleStart,
          cycleEnd: allocation.cycleEnd,
        }
      : null,
    periodChange,
  };
}
