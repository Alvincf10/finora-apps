"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney, fromMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";

type Point = {
  shortLabel: string;
  label: string;
  expenses: number;
  offset: number;
  selected?: boolean;
};

function axisTick(value: number, currency: Currency) {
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

function TrendTooltip({
  active,
  payload,
  currency,
  locale,
}: {
  active?: boolean;
  payload?: Array<{ payload?: Point; value?: number | string }>;
  currency: Currency;
  locale: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="rounded-xl border border-border bg-[#0f1915] px-3 py-2 shadow-xl">
      <p className="mb-1 text-xs text-[#91A39A]">{row?.label}</p>
      <p className="text-sm font-semibold tabular-nums text-[#F3F7F4]">
        {formatMoney(Number(payload[0]?.value ?? 0), currency, locale)}
      </p>
    </div>
  );
}

export function WeeklyTrendBars({
  data,
  currency,
  intlLocale,
  onSelectOffset,
}: {
  data: Point[];
  currency: Currency;
  intlLocale: string;
  onSelectOffset?: (offset: number) => void;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#26362F" />
        <XAxis
          dataKey="shortLabel"
          tick={{ fontSize: 11, fill: "#91A39A" }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "#91A39A" }}
          tickFormatter={(v) => axisTick(Number(v), currency)}
          width={44}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          cursor={{ fill: "rgba(53,217,154,0.08)" }}
          content={
            <TrendTooltip currency={currency} locale={intlLocale} />
          }
        />
        <Bar
          dataKey="expenses"
          radius={[6, 6, 0, 0]}
          maxBarSize={36}
          cursor={onSelectOffset ? "pointer" : "default"}
          onClick={(entry) => {
            const offset = (entry as { offset?: number })?.offset;
            if (typeof offset === "number" && onSelectOffset) {
              onSelectOffset(offset);
            }
          }}
        >
          {data.map((row) => (
            <Cell
              key={row.offset}
              fill={row.selected ? "#35D99A" : "#A78BFA"}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
