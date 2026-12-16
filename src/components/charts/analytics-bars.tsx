"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney, fromMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";

function moneyTick(value: number, currency: Currency) {
  const major = fromMinorUnits(value, currency);
  if (currency === "IDR") {
    if (Math.abs(major) >= 1_000_000) {
      return `${(major / 1_000_000).toFixed(1)}jt`;
    }
    if (Math.abs(major) >= 1_000) {
      return `${Math.round(major / 1_000)}rb`;
    }
  }
  return String(Math.round(major));
}

type CashFlowRow = {
  short: string;
  label: string;
  income: number;
  expense: number;
  net: number;
};

type CategoryRow = {
  name: string;
  fullName: string;
  current: number;
  average: number;
};

type DonutRow = {
  name: string;
  value: number;
  color: string;
};

function DarkTooltip({
  active,
  payload,
  label,
  currency,
  locale,
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    color?: string;
    dataKey?: string | number;
  }>;
  label?: string;
  currency: Currency;
  locale: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[11rem] rounded-xl border border-border bg-[#0f1915] px-3 py-2.5 shadow-xl">
      <p className="mb-2 text-xs font-medium text-[#F3F7F4]">{label}</p>
      <div className="space-y-1.5">
        {payload.map((entry) => (
          <div
            key={String(entry.dataKey ?? entry.name)}
            className="flex items-center justify-between gap-4 text-sm"
          >
            <span className="inline-flex items-center gap-2 text-[#91A39A]">
              <span
                className="size-2.5 rounded-full"
                style={{ background: entry.color ?? "#35D99A" }}
              />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-[#F3F7F4]">
              {formatMoney(Number(entry.value ?? 0), currency, locale)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalyticsCashFlowChart({
  data,
  currency,
  intlLocale,
  incomeLabel,
  expenseLabel,
  netLabel,
}: {
  data: CashFlowRow[];
  currency: Currency;
  intlLocale: string;
  incomeLabel: string;
  expenseLabel: string;
  netLabel: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#26362F" />
        <XAxis
          dataKey="short"
          tick={{ fontSize: 12, fill: "#91A39A" }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "#91A39A" }}
          tickFormatter={(v) => moneyTick(Number(v), currency)}
          width={48}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          content={
            <DarkTooltip currency={currency} locale={intlLocale} />
          }
        />
        <Legend />
        <Bar dataKey="income" name={incomeLabel} fill="#35D99A" radius={[4, 4, 0, 0]} maxBarSize={28} />
        <Bar dataKey="expense" name={expenseLabel} fill="#A78BFA" radius={[4, 4, 0, 0]} maxBarSize={28} />
        <Line
          type="monotone"
          dataKey="net"
          name={netLabel}
          stroke="#F3F7F4"
          strokeWidth={2}
          dot={{ r: 3, fill: "#F3F7F4" }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function AnalyticsCategoryChart({
  data,
  currency,
  intlLocale,
  currentLabel,
  averageLabel,
}: {
  data: CategoryRow[];
  currency: Currency;
  intlLocale: string;
  currentLabel: string;
  averageLabel: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 8 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#26362F" />
        <XAxis
          type="number"
          tick={{ fontSize: 11, fill: "#91A39A" }}
          tickFormatter={(v) => moneyTick(Number(v), currency)}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={72}
          tick={{ fontSize: 11, fill: "#91A39A" }}
        />
        <Tooltip
          content={
            <DarkTooltip currency={currency} locale={intlLocale} />
          }
        />
        <Legend />
        <Bar dataKey="current" name={currentLabel} fill="#35D99A" radius={4} />
        <Bar dataKey="average" name={averageLabel} fill="#91A39A" radius={4} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function AnalyticsSpendDonut({
  data,
  currency,
  intlLocale,
  centerLabel,
  total,
}: {
  data: DonutRow[];
  currency: Currency;
  intlLocale: string;
  centerLabel: string;
  total: number;
}) {
  if (data.length === 0 || total <= 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        —
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="88%"
            paddingAngle={2}
            stroke="transparent"
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) =>
              formatMoney(Number(value ?? 0), currency, intlLocale)
            }
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-[11px] text-muted-foreground">{centerLabel}</p>
        <p className="text-sm font-semibold tabular-nums md:text-base">
          {formatMoney(total, currency, intlLocale)}
        </p>
      </div>
    </div>
  );
}
