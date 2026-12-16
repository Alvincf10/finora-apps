"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney, fromMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";

type Point = { label: string; amount: number };

function axisTick(value: number, currency: Currency) {
  const major = fromMinorUnits(value, currency);
  if (currency === "IDR") {
    if (Math.abs(major) >= 1_000_000) {
      const jt = major / 1_000_000;
      return `${Number.isInteger(jt) ? jt : jt.toFixed(1)}jt`;
    }
    if (Math.abs(major) >= 1_000) {
      return `${Math.round(major / 1_000)}rb`;
    }
  }
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: currency === "IDR" ? 0 : 2,
  }).format(major);
}

function SpendTooltip({
  active,
  payload,
  label,
  currency,
  locale,
}: {
  active?: boolean;
  payload?: Array<{ value?: number | string }>;
  label?: string;
  currency: Currency;
  locale: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-[#0f1915] px-3 py-2 shadow-xl">
      <p className="mb-1 text-xs text-[#91A39A]">{label}</p>
      <p className="text-sm font-semibold tabular-nums text-[#F3F7F4]">
        {formatMoney(Number(payload[0]?.value ?? 0), currency, locale)}
      </p>
    </div>
  );
}

export function BudgetSpendBars({
  data,
  currency = "IDR",
  locale = "id-ID",
}: {
  data: Point[];
  currency?: Currency;
  locale?: string;
}) {
  const empty = data.every((d) => d.amount === 0);

  if (empty) {
    return (
      <div className="flex h-full min-h-[180px] items-center justify-center text-sm text-muted-foreground">
        Belum ada pengeluaran minggu ini.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid
          strokeDasharray="3 3"
          vertical={false}
          stroke="#26362F"
        />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tick={{ fill: "#91A39A", fontSize: 12 }}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={40}
          tick={{ fill: "#91A39A", fontSize: 11 }}
          tickFormatter={(v) => axisTick(Number(v), currency)}
        />
        <Tooltip
          cursor={{ fill: "rgba(53,217,154,0.08)" }}
          content={
            <SpendTooltip currency={currency} locale={locale} />
          }
        />
        <Bar
          dataKey="amount"
          fill="#35D99A"
          radius={[8, 8, 0, 0]}
          maxBarSize={36}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
