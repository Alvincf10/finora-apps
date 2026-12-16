"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney, fromMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";

type Point = {
  label: string;
  income: number;
  expense: number;
};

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

function CashFlowTooltip({
  active,
  payload,
  label,
  currency,
  locale,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string | number; value?: number | string; color?: string }>;
  label?: string;
  currency: Currency;
  locale: string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="min-w-[12rem] rounded-xl border border-border bg-[#0f1915] px-3 py-2.5 shadow-xl">
      <p className="mb-2 text-xs font-medium text-[#F3F7F4]">{label}</p>
      <div className="space-y-1.5">
        {payload.map((entry) => {
          const key = String(entry.dataKey ?? "");
          const name = key === "income" ? "Income" : "Expense";
          const amount = Number(entry.value ?? 0);
          return (
            <div
              key={key}
              className="flex items-center justify-between gap-4 text-sm"
            >
              <span className="inline-flex items-center gap-2 text-[#91A39A]">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: entry.color ?? "#35D99A" }}
                />
                {name}
              </span>
              <span className="font-semibold tabular-nums text-[#F3F7F4]">
                {formatMoney(amount, currency, locale)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CashFlowBars({
  data,
  currency = "IDR",
  locale = "id-ID",
}: {
  data: Point[];
  currency?: Currency;
  locale?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid
          strokeDasharray="3 3"
          vertical={false}
          stroke="#26362F"
        />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: "#91A39A" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "#91A39A" }}
          axisLine={false}
          tickLine={false}
          width={52}
          tickFormatter={(v) => axisTick(Number(v), currency)}
        />
        <Tooltip
          cursor={{ fill: "rgba(53, 217, 154, 0.06)" }}
          content={
            <CashFlowTooltip currency={currency} locale={locale} />
          }
        />
        <Legend
          verticalAlign="top"
          align="right"
          iconType="circle"
          wrapperStyle={{ paddingBottom: 8, fontSize: 12, color: "#91A39A" }}
        />
        <Bar
          dataKey="income"
          name="Income"
          fill="#35D99A"
          radius={[6, 6, 0, 0]}
          maxBarSize={28}
        />
        <Bar
          dataKey="expense"
          name="Expense"
          fill="#A78BFA"
          radius={[6, 6, 0, 0]}
          maxBarSize={28}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
