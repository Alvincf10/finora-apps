"use client";

import Link from "next/link";
import { useApi } from "@/lib/use-api";
import { formatMoney } from "@/lib/money";
import { useI18n } from "@/components/i18n-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  deriveHealthPresentation,
  type HealthStatus,
} from "@/lib/financial/metrics/health-presentation";
import type { Currency } from "@/types";

type HealthPayload = {
  currency: Currency;
  income: { value: number };
  expense: { value: number };
  netCashFlow: { value: number };
  totalAssets: { value: number };
  liquidAssets: { value: number };
  totalLiabilities: { value: number };
  netWorth: { value: number };
  debtRatio: { value: number | null; available: boolean };
  emergencyCoverageMonths: { value: number | null; available: boolean };
  savingsRate: { value: number | null; available: boolean };
  period: { label?: string };
  quality: string[];
};

type ForecastPayload = {
  shortfallCount?: number;
  shortfalls?: unknown[];
};

const STATUS: Record<HealthStatus, { label: string; blurb: string; tone: string }> = {
  STABLE: {
    label: "Stable",
    blurb: "Keuanganmu terkontrol dan sesuai rencana.",
    tone: "text-primary",
  },
  TIGHT: {
    label: "Tight",
    blurb: "Masih aman, tapi ruang gerak mulai sempit.",
    tone: "text-warning",
  },
  AT_RISK: {
    label: "At Risk",
    blurb: "Ada tekanan cash flow — prioritas tindakan diperlukan.",
    tone: "text-warning",
  },
  CRITICAL: {
    label: "Critical",
    blurb: "Risiko singkat atau beban utang tinggi — bertindak sekarang.",
    tone: "text-destructive",
  },
};

export default function FinancialHealthPage() {
  const { intlLocale } = useI18n();
  const { data, error, isLoading } = useApi<HealthPayload>("/api/financial-health");
  const { data: forecast } = useApi<ForecastPayload>("/api/cash-flow-forecast", {
    shouldRetryOnError: false,
  });

  if (isLoading && !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="finora-surface p-6">
        <p className="text-sm text-muted-foreground">
          Tidak bisa memuat financial health.
        </p>
      </div>
    );
  }

  const currency = data.currency;
  const money = (n: number) => formatMoney(n, currency, intlLocale);
  const shortfallCount = forecast?.shortfalls?.length ?? 0;
  const presentation = deriveHealthPresentation({
    emergencyCoverageMonths: data.emergencyCoverageMonths.available
      ? data.emergencyCoverageMonths.value
      : null,
    debtRatio: data.debtRatio.available ? data.debtRatio.value : null,
    netCashFlow: data.netCashFlow.value,
    shortfallCount,
    liquidAssets: data.liquidAssets.value,
  });
  const copy = STATUS[presentation.status];

  const metrics = [
    { label: "Income", value: money(data.income.value) },
    { label: "Expense", value: money(data.expense.value) },
    { label: "Net cash flow", value: money(data.netCashFlow.value) },
    { label: "Total assets", value: money(data.totalAssets.value) },
    { label: "Liquid assets", value: money(data.liquidAssets.value) },
    { label: "Liabilities", value: money(data.totalLiabilities.value) },
    { label: "Net worth", value: money(data.netWorth.value) },
    {
      label: "Debt burden",
      value:
        data.debtRatio.available && data.debtRatio.value != null
          ? `${Math.round(data.debtRatio.value)}%`
          : "—",
    },
    {
      label: "Runway",
      value:
        data.emergencyCoverageMonths.available &&
        data.emergencyCoverageMonths.value != null
          ? `${data.emergencyCoverageMonths.value.toFixed(1)} bulan`
          : "—",
    },
    {
      label: "Savings rate",
      value:
        data.savingsRate.available && data.savingsRate.value != null
          ? `${data.savingsRate.value}%`
          : "—",
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            Financial Health
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.period.label ?? "Pay cycle"} · dari engine deterministic
          </p>
        </div>
        <Link
          href="/dashboard"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-full")}
        >
          Kembali ke Overview
        </Link>
      </div>

      <section className="finora-surface p-6">
        <p className={cn("text-3xl font-semibold", copy.tone)}>{copy.label}</p>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">{copy.blurb}</p>
        <p className="mt-3 text-xs text-muted-foreground">
          Status diturunkan dari runway, debt burden, net cash flow, dan
          shortfall forecast — tanpa skor numerik palsu.
        </p>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map((m) => (
          <div key={m.label} className="finora-surface p-4">
            <p className="text-xs text-muted-foreground">{m.label}</p>
            <p className="mt-2 text-xl font-semibold tabular-money">{m.value}</p>
          </div>
        ))}
      </div>

      {data.quality.length > 0 ? (
        <p className="text-xs text-warning">
          Data notes: {data.quality.join(", ")}
        </p>
      ) : null}
    </div>
  );
}
