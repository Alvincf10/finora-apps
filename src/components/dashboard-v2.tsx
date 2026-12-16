"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Droplets,
  Home,
  Landmark,
  Layers,
  TrendingUp,
  UserRound,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  deriveHealthPresentation,
  type HealthStatus,
} from "@/lib/financial/metrics/health-presentation";
import type { Currency } from "@/types";

const CashFlowBars = dynamic(
  () =>
    import("@/components/charts/cash-flow-bars").then((m) => m.CashFlowBars),
  {
    ssr: false,
    loading: () => (
      <div className="h-full animate-pulse rounded-xl bg-muted/60" />
    ),
  }
);

type MoneyFn = (amount: number, currency?: Currency) => string;

export type DashboardV2CommandCenter = {
  health: {
    currency: Currency;
    income: number;
    expense: number;
    netCashFlow: number;
    totalAssets?: number;
    liquidAssets: number;
    netWorth: number;
    totalLiabilities: number;
    debtRatio?: number | null;
    debtRatioAvailable?: boolean;
    emergencyCoverageMonths: number | null;
    cycleLabel?: string;
    cycleStart?: string | null;
    cycleEnd?: string | null;
  };
  forecast: {
    horizonDays: number;
    endingBalance: number;
    shortfallCount: number;
  };
  actions: {
    counts: { total: number; critical: number };
    top: Array<{
      id: string;
      priority: string;
      title: string;
      message: string;
      href?: string;
      source: string;
    }>;
  };
  roadmap: {
    currentStep: number | null;
    progressPercent: number;
    completedCount?: number;
    totalSteps?: number;
    focusTitle: string | null;
    focusProgress?: number | null;
    focusGapRemaining?: number | null;
    focusGapUnit?: string | null;
    focusProgressMeta?: {
      current: number;
      target: number;
      unit: string;
    } | null;
  };
  payday: {
    status: string;
    currency: Currency;
    salary: number;
    allocated: number | null;
    remaining: number;
    envelopeCount: number;
    buckets?: Array<{ key: string; label: string; amount: number }>;
    cycleEnd?: string | Date;
  } | null;
  periodChange: {
    netDelta: number;
    incomeDelta: number;
    expenseDelta: number;
    previousLabel: string;
    currency: Currency;
  } | null;
};

type BreakdownRow = {
  categoryId: string;
  name: string;
  amount: number;
  pct: number;
};

type TxRow = {
  _id: string;
  type: string;
  amount: number;
  currency: Currency;
  description?: string;
  date: string;
  categoryId?: { name?: string };
  accountId?: { name?: string };
};

type DebtDue = {
  debtId: string;
  name: string;
  currency: Currency;
  remainingDue: number;
  dueDate?: string;
};

type FixedDue = {
  fixedCostId: string;
  name: string;
  amount: number;
  currency: Currency;
  dueDate: string;
};

const STATUS_COPY: Record<
  HealthStatus,
  { label: string; blurb: string; tone: string }
> = {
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

const BUCKET_COLORS: Record<string, string> = {
  debt_cc: "#F16C78",
  fixed: "#A78BFA",
  buffer: "#35D99A",
  living: "#F5B94C",
  goals: "#5B8DEF",
  other: "#91A39A",
};

function actionCta(href?: string) {
  if (!href) return { label: "Lihat", href: "/alerts" };
  if (href.includes("debt") || href.includes("fixed-cost")) {
    return { label: "Bayar", href };
  }
  if (href.includes("payday")) return { label: "Review", href };
  if (href.includes("budget")) return { label: "Atur", href };
  if (href.includes("simulator")) return { label: "Simulate", href };
  return { label: "Lihat", href };
}

function HealthGauge({ fill, status }: { fill: number; status: HealthStatus }) {
  const pct = Math.round(fill * 100);
  const color =
    status === "STABLE"
      ? "#35D99A"
      : status === "TIGHT"
        ? "#F5B94C"
        : status === "AT_RISK"
          ? "#F5B94C"
          : "#F16C78";

  return (
    <div className="relative mx-auto h-28 w-44">
      <svg viewBox="0 0 180 100" className="h-full w-full">
        <path
          d="M20 90 A70 70 0 0 1 160 90"
          fill="none"
          stroke="currentColor"
          strokeWidth="12"
          className="text-border"
          strokeLinecap="round"
        />
        <path
          d="M20 90 A70 70 0 0 1 160 90"
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${Math.max(fill, 0.05) * 220} 220`}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-1 text-center">
        <p className="text-xs text-muted-foreground">Status</p>
        <p className={cn("text-lg font-semibold tabular-money", STATUS_COPY[status].tone)}>
          {STATUS_COPY[status].label}
        </p>
        <p className="sr-only">Gauge fill {pct}%</p>
      </div>
    </div>
  );
}

function Delta({
  value,
  money,
  currency,
}: {
  value: number;
  money: MoneyFn;
  currency: Currency;
}) {
  if (value === 0) {
    return <span className="text-xs text-muted-foreground">vs prev. cycle</span>;
  }
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium",
        up ? "text-primary" : "text-destructive"
      )}
    >
      <Icon className="size-3.5" />
      {money(Math.abs(value), currency)} vs prev.
    </span>
  );
}

const CATEGORY_ICONS: Array<{
  match: RegExp;
  icon: LucideIcon;
  color: string;
  bg: string;
}> = [
  {
    match: /living|housing|sewa|rent|rumah/i,
    icon: Home,
    color: "#35D99A",
    bg: "rgba(53,217,154,0.15)",
  },
  {
    match: /food|makan|drink|minum|grocery/i,
    icon: Utensils,
    color: "#A78BFA",
    bg: "rgba(167,139,250,0.15)",
  },
  {
    match: /transport|bensin|fuel|gojek|grab/i,
    icon: Droplets,
    color: "#F5B94C",
    bg: "rgba(245,185,76,0.15)",
  },
  {
    match: /debt|hutang|cicilan|loan/i,
    icon: Landmark,
    color: "#F16C78",
    bg: "rgba(241,108,120,0.15)",
  },
  {
    match: /bill|util|listrik|internet|air/i,
    icon: Layers,
    color: "#5B8DEF",
    bg: "rgba(91,141,239,0.15)",
  },
];

function categoryVisual(name: string, index: number) {
  const found = CATEGORY_ICONS.find((c) => c.match.test(name));
  if (found) return found;
  const fallback = [
    { icon: Layers, color: "#35D99A", bg: "rgba(53,217,154,0.15)" },
    { icon: Home, color: "#A78BFA", bg: "rgba(167,139,250,0.15)" },
    { icon: Droplets, color: "#F5B94C", bg: "rgba(245,185,76,0.15)" },
    { icon: Utensils, color: "#5B8DEF", bg: "rgba(91,141,239,0.15)" },
    { icon: Wallet, color: "#91A39A", bg: "rgba(145,163,154,0.15)" },
  ][index % 5];
  return fallback;
}

function Donut({
  rows,
  totalLabel,
  money,
  currency,
}: {
  rows: BreakdownRow[];
  totalLabel: string;
  money: MoneyFn;
  currency: Currency;
}) {
  const top = rows.slice(0, 5);
  const sum = top.reduce((s, r) => s + r.amount, 0) || 1;
  let acc = 0;
  const segments = top.map((r, i) => {
    const visual = categoryVisual(r.name, i);
    const start = acc / sum;
    acc += r.amount;
    const end = acc / sum;
    return { ...r, start, end, color: visual.color, visual };
  });

  const gradient = segments
    .map(
      (s) =>
        `${s.color} ${Math.round(s.start * 100)}% ${Math.round(s.end * 100)}%`
    )
    .join(", ");

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div
        className="relative size-40 shrink-0 rounded-full"
        style={{
          background:
            top.length === 0
              ? "var(--border)"
              : `conic-gradient(${gradient})`,
        }}
      >
        <div className="absolute inset-3.5 flex flex-col items-center justify-center rounded-full bg-card text-center shadow-inner">
          <p className="px-2 text-sm font-semibold tabular-money leading-tight">
            {totalLabel}
          </p>
          <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
            Total Expense
          </p>
        </div>
      </div>
      <ul className="w-full space-y-2.5 text-sm">
        {top.map((r, i) => {
          const visual = categoryVisual(r.name, i);
          const Icon = visual.icon;
          return (
            <li
              key={r.categoryId}
              className="flex items-center justify-between gap-3"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: visual.bg, color: visual.color }}
                >
                  <Icon className="size-3.5" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{r.name}</span>
                  <span className="block text-xs tabular-money text-muted-foreground">
                    {money(r.amount, currency)}
                  </span>
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-money">
                {Math.round(r.pct)}%
              </span>
            </li>
          );
        })}
        {top.length === 0 ? (
          <li className="text-muted-foreground">Belum ada pengeluaran.</li>
        ) : null}
      </ul>
    </div>
  );
}

export function DashboardV2({
  userName,
  cycleLabel,
  money,
  locale,
  cc,
  cashFlow,
  breakdown,
  recentTransactions,
  upcomingDebts,
  upcomingFixed,
}: {
  userName?: string | null;
  cycleLabel: string;
  money: MoneyFn;
  locale: string;
  cc: DashboardV2CommandCenter;
  cashFlow: Array<{ label: string; income: number; expense: number }>;
  breakdown: BreakdownRow[];
  recentTransactions: TxRow[];
  upcomingDebts: DebtDue[];
  upcomingFixed: FixedDue[];
}) {
  const hour = new Date().getHours();
  const greeting =
    hour < 11 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (userName ?? "there").split(" ")[0];

  const health = deriveHealthPresentation({
    emergencyCoverageMonths: cc.health.emergencyCoverageMonths,
    debtRatio:
      cc.health.debtRatioAvailable === false
        ? null
        : (cc.health.debtRatio ?? null),
    netCashFlow: cc.health.netCashFlow,
    shortfallCount: cc.forecast.shortfallCount,
    liquidAssets: cc.health.liquidAssets,
  });
  const statusCopy = STATUS_COPY[health.status];
  const currency = cc.health.currency;
  const totalAssets = cc.health.totalAssets ?? cc.health.liquidAssets;
  const topActions = cc.actions.top.slice(0, 3);
  const buckets = cc.payday?.buckets ?? [];
  const bucketTotal = buckets.reduce((s, b) => s + b.amount, 0) || 1;
  const expenseTotal = breakdown.reduce((s, r) => s + r.amount, 0);

  const focusMeta = cc.roadmap.focusProgressMeta;
  const ladderPct =
    focusMeta && focusMeta.target > 0
      ? Math.min(100, Math.round((focusMeta.current / focusMeta.target) * 100))
      : cc.roadmap.focusProgress != null
        ? Math.round(cc.roadmap.focusProgress)
        : cc.roadmap.progressPercent;

  const cycleRange = (() => {
    const start = cc.health.cycleStart ? new Date(cc.health.cycleStart) : null;
    const end = cc.health.cycleEnd ? new Date(cc.health.cycleEnd) : null;
    if (!start || !end) return cycleLabel;
    const fmt = (d: Date) =>
      d.toLocaleDateString(locale, { day: "numeric", month: "short" });
    return `${fmt(start)} – ${fmt(end)} ${end.getFullYear()}`;
  })();

  const nextPayday = cc.payday?.cycleEnd
    ? new Date(cc.payday.cycleEnd).toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Here&apos;s your financial overview for this pay cycle.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
          <span className="size-1.5 rounded-full bg-primary" />
          Pay Cycle · {cycleRange}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <section className="finora-surface p-5 xl:col-span-3">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-muted-foreground">
                Financial Health
              </p>
              <p className={cn("mt-1 text-2xl font-semibold", statusCopy.tone)}>
                {statusCopy.label}
              </p>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {statusCopy.blurb}
              </p>
            </div>
            <Link
              href="/financial-health"
              className="text-xs font-medium text-primary hover:underline"
            >
              Detail
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
            <HealthGauge fill={health.gaugeFill} status={health.status} />
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-surface-elevated/80 p-3">
                <p className="text-[11px] text-muted-foreground">Runway</p>
                <p className="mt-1 text-lg font-semibold tabular-money">
                  {cc.health.emergencyCoverageMonths != null
                    ? `${cc.health.emergencyCoverageMonths.toFixed(1)} bln`
                    : "—"}
                </p>
              </div>
              <div className="rounded-xl bg-surface-elevated/80 p-3">
                <p className="text-[11px] text-muted-foreground">Free Cash</p>
                <p className="mt-1 text-lg font-semibold tabular-money">
                  {money(cc.health.liquidAssets, currency)}
                </p>
              </div>
              <div className="rounded-xl bg-surface-elevated/80 p-3">
                <p className="text-[11px] text-muted-foreground">Debt Burden</p>
                <p className="mt-1 text-lg font-semibold tabular-money">
                  {cc.health.debtRatioAvailable !== false &&
                  cc.health.debtRatio != null
                    ? `${Math.round(cc.health.debtRatio)}%`
                    : "—"}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="finora-surface p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold">Action Center</h2>
              {cc.actions.counts.total > 0 ? (
                <span className="rounded-full bg-destructive px-2 py-0.5 text-[11px] font-semibold text-white">
                  {Math.min(cc.actions.counts.total, 99)}
                </span>
              ) : null}
            </div>
            <Link
              href="/alerts"
              className="text-xs font-medium text-primary hover:underline"
            >
              Semua
            </Link>
          </div>
          <div className="space-y-3">
            {topActions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tidak ada aksi mendesak saat ini.
              </p>
            ) : (
              topActions.map((a) => {
                const cta = actionCta(a.href);
                return (
                  <div
                    key={`${a.source}-${a.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface-elevated/50 p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{a.title}</p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                        {a.message}
                      </p>
                    </div>
                    <Link
                      href={cta.href}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "shrink-0 rounded-full"
                      )}
                    >
                      {cta.label}
                    </Link>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(
          [
            {
              label: "Total Assets",
              value: totalAssets,
              delta: cc.periodChange?.incomeDelta,
              accent: false,
              icon: TrendingUp,
              iconBg: "bg-[#A78BFA]/15 text-[#A78BFA]",
            },
            {
              label: "Total Liabilities",
              value: cc.health.totalLiabilities,
              delta: null as number | null,
              accent: false,
              danger: true,
              icon: Landmark,
              iconBg: "bg-destructive/15 text-destructive",
            },
            {
              label: "Net Worth",
              value: cc.health.netWorth,
              delta: cc.periodChange?.netDelta,
              accent: false,
              icon: UserRound,
              iconBg: "bg-primary/15 text-primary",
            },
            {
              label: "Available Cash",
              value: cc.health.liquidAssets,
              delta: null as number | null,
              accent: true,
              icon: Wallet,
              iconBg: "bg-primary/20 text-primary",
            },
          ] as const
        ).map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={cn(
                "finora-surface p-4",
                kpi.accent &&
                  "border-primary/40 bg-primary/10 shadow-[0_0_24px_color-mix(in_srgb,var(--primary)_18%,transparent)]"
              )}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl",
                    kpi.iconBg
                  )}
                >
                  <Icon className="size-4" strokeWidth={2} />
                </span>
                <p className="text-xs text-muted-foreground">{kpi.label}</p>
              </div>
              <p
                className={cn(
                  "text-2xl font-semibold tabular-money tracking-tight",
                  "danger" in kpi && kpi.danger && "text-destructive",
                  kpi.accent && "text-primary"
                )}
              >
                {money(kpi.value, currency)}
              </p>
              <div className="mt-2">
                {kpi.delta != null && cc.periodChange ? (
                  <Delta
                    value={kpi.delta}
                    money={money}
                    currency={cc.periodChange.currency}
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">
                    This pay cycle
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="finora-surface p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <TrendingUp className="size-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold">Cash Flow</h2>
                <p className="text-xs text-muted-foreground">
                  Income vs expense · {cycleLabel}
                </p>
              </div>
            </div>
            <Link
              href="/reports"
              className="text-xs font-medium text-primary hover:underline"
            >
              Detail
            </Link>
          </div>
          <div className="h-64">
            <CashFlowBars
              data={cashFlow}
              currency={currency}
              locale={locale}
            />
          </div>
        </section>

        <section className="finora-surface p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-xl bg-secondary/15 text-secondary">
                <Layers className="size-4" />
              </span>
              <h2 className="text-base font-semibold">Spending by Category</h2>
            </div>
            <Link
              href="/transactions"
              className="text-xs font-medium text-primary hover:underline"
            >
              Transaksi
            </Link>
          </div>
          <Donut
            rows={breakdown}
            totalLabel={money(expenseTotal, currency)}
            money={money}
            currency={currency}
          />
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="finora-surface p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-9 items-center justify-center rounded-xl bg-warning/15 text-warning">
                <CalendarDays className="size-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold">Payday Plan</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {nextPayday
                    ? `Gajian berikutnya: ${nextPayday}. `
                    : ""}
                  {cc.payday
                    ? `Alokasi ${cc.payday.status.toLowerCase()} siap direview.`
                    : "Belum ada alokasi — buat di Payday."}
                </p>
              </div>
            </div>
            <Link
              href="/payday"
              className={cn(
                buttonVariants({ size: "sm" }),
                "rounded-full"
              )}
            >
              Review Alokasi
              <ArrowRight className="ml-1 size-3.5" />
            </Link>
          </div>
          {buckets.length > 0 ? (
            <>
              <div className="flex h-3 overflow-hidden rounded-full bg-border">
                {buckets.map((b) => (
                  <div
                    key={b.key}
                    style={{
                      width: `${(b.amount / bucketTotal) * 100}%`,
                      background: BUCKET_COLORS[b.key] ?? "#91A39A",
                    }}
                    title={`${b.label}: ${money(b.amount, cc.payday?.currency)}`}
                  />
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
                {buckets.map((b) => (
                  <span key={b.key} className="inline-flex items-center gap-1.5">
                    <span
                      className="size-2 rounded-full"
                      style={{
                        background: BUCKET_COLORS[b.key] ?? "#91A39A",
                      }}
                    />
                    {b.label} ({Math.round((b.amount / bucketTotal) * 100)}%)
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              Waterfall alokasi akan muncul setelah payday draft/active dibuat.
            </div>
          )}
        </section>

        <section className="finora-surface p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Layers className="size-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold">Tangga Ternak Uang</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Step {cc.roadmap.currentStep ?? "—"} dari{" "}
                  {cc.roadmap.totalSteps ?? 7}
                </p>
              </div>
            </div>
            <Link
              href="/insights"
              className={cn(
                buttonVariants({ size: "sm", variant: "outline" }),
                "rounded-full"
              )}
            >
              Lihat Detail
            </Link>
          </div>
          {cc.roadmap.focusTitle ? (
            <p className="mb-2 text-sm font-medium">{cc.roadmap.focusTitle}</p>
          ) : null}
          <Progress value={ladderPct} className="h-2.5" />
          <p className="mt-2 text-xs text-muted-foreground">
            {focusMeta
              ? `Sisa ${money(Math.max(0, focusMeta.target - focusMeta.current), currency)} dari total ${money(focusMeta.target, currency)}`
              : cc.roadmap.focusGapRemaining != null &&
                  cc.roadmap.focusGapUnit === "IDR"
                ? `Sisa ${money(cc.roadmap.focusGapRemaining, currency)}`
                : `Progress ladder ${cc.roadmap.progressPercent}%`}
          </p>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="finora-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Recent Transactions</h2>
            <Link
              href="/transactions"
              className="text-xs font-medium text-primary hover:underline"
            >
              Semua
            </Link>
          </div>
          <div className="space-y-3">
            {recentTransactions.slice(0, 5).map((tx) => (
              <div
                key={tx._id}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {tx.description || tx.categoryId?.name || tx.type}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {tx.type === "TRANSFER" ? "Transfer · " : ""}
                    {tx.accountId?.name ?? "—"} ·{" "}
                    {new Date(tx.date).toLocaleDateString(locale, {
                      day: "numeric",
                      month: "short",
                    })}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 font-medium tabular-money",
                    tx.type === "INCOME"
                      ? "text-primary"
                      : tx.type === "TRANSFER"
                        ? "text-muted-foreground"
                        : "text-foreground"
                  )}
                >
                  {tx.type === "EXPENSE"
                    ? "−"
                    : tx.type === "INCOME"
                      ? "+"
                      : ""}
                  {money(tx.amount, tx.currency)}
                </span>
              </div>
            ))}
            {recentTransactions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada transaksi.</p>
            ) : null}
          </div>
        </section>

        <section className="finora-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Upcoming Payments</h2>
            <Link
              href="/debts"
              className="text-xs font-medium text-primary hover:underline"
            >
              Kelola
            </Link>
          </div>
          <div className="space-y-3">
            {upcomingDebts.slice(0, 4).map((d) => (
              <div
                key={d.debtId}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{d.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Hutang
                    {d.dueDate
                      ? ` · ${new Date(d.dueDate).toLocaleDateString(locale, {
                          day: "numeric",
                          month: "short",
                        })}`
                      : ""}
                  </p>
                </div>
                <span className="tabular-money text-destructive">
                  {money(d.remainingDue, d.currency)}
                </span>
              </div>
            ))}
            {upcomingFixed.slice(0, 3).map((f) => (
              <div
                key={f.fixedCostId}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{f.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Fixed ·{" "}
                    {new Date(f.dueDate).toLocaleDateString(locale, {
                      day: "numeric",
                      month: "short",
                    })}
                  </p>
                </div>
                <span className="tabular-money">
                  {money(f.amount, f.currency)}
                </span>
              </div>
            ))}
            {upcomingDebts.length === 0 && upcomingFixed.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Tidak ada tagihan mendatang di cycle ini.
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Optional hook helper — session name for greeting without prop drilling. */
export function useDashboardGreetingName() {
  const { data } = useSession();
  return data?.user?.name ?? null;
}
