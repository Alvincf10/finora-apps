/** Client-safe debt history sort / month grouping. */

export type DebtHistorySortable = {
  sortAt: string;
};

export type DebtHistoryAmountable = {
  originalAmount: number;
  currency: string;
};

export type DebtHistoryMonthGroup<T extends DebtHistorySortable> = {
  /** `YYYY-MM` */
  key: string;
  label: string;
  items: T[];
};

function monthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** Newest payment first. Missing dates sink to the bottom. */
export function sortDebtHistoryNewestFirst<T extends DebtHistorySortable>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const ta = a.sortAt ? new Date(a.sortAt).getTime() : 0;
    const tb = b.sortAt ? new Date(b.sortAt).getTime() : 0;
    return tb - ta;
  });
}

/**
 * Group sorted history into calendar months (newest month first).
 * `locale` is a BCP 47 tag (e.g. `id-ID`) for month labels.
 */
export function groupDebtHistoryByMonth<T extends DebtHistorySortable>(
  items: T[],
  locale: string = "id-ID"
): DebtHistoryMonthGroup<T>[] {
  const sorted = sortDebtHistoryNewestFirst(items);
  const groups = new Map<string, DebtHistoryMonthGroup<T>>();

  for (const item of sorted) {
    const date = item.sortAt ? new Date(item.sortAt) : new Date(0);
    const key = monthKey(date);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        label: date.toLocaleDateString(locale, {
          month: "long",
          year: "numeric",
        }),
        items: [],
      };
      groups.set(key, group);
    }
    group.items.push(item);
  }

  return [...groups.values()];
}

/** Sum original amounts in a month group, split by currency. */
export function sumDebtHistoryMonthTotals<T extends DebtHistoryAmountable>(
  items: T[]
): Array<{ currency: string; total: number }> {
  const byCurrency = new Map<string, number>();
  for (const item of items) {
    const currency = item.currency || "IDR";
    byCurrency.set(
      currency,
      (byCurrency.get(currency) ?? 0) + (item.originalAmount ?? 0)
    );
  }
  return [...byCurrency.entries()].map(([currency, total]) => ({
    currency,
    total,
  }));
}

export type PaymentAmountable = {
  amount: number;
  currency: string;
};

/** Sum payment amounts in a group, split by currency. */
export function sumPaymentHistoryMonthTotals<T extends PaymentAmountable>(
  items: T[]
): Array<{ currency: string; total: number }> {
  const byCurrency = new Map<string, number>();
  for (const item of items) {
    const currency = item.currency || "IDR";
    byCurrency.set(
      currency,
      (byCurrency.get(currency) ?? 0) + (item.amount ?? 0)
    );
  }
  return [...byCurrency.entries()].map(([currency, total]) => ({
    currency,
    total,
  }));
}

export type MonthlyPaymentPoint = {
  key: string;
  label: string;
  amount: number;
};

/**
 * Last `monthCount` calendar months (oldest → newest) of payment totals
 * for a single reporting currency. Empty months included as 0.
 */
export function buildPaymentMonthlySeries(
  payments: Array<{ date: string; amount: number; currency: string }>,
  currency: string,
  monthCount = 6,
  now = new Date(),
  locale = "id-ID"
): MonthlyPaymentPoint[] {
  const points: MonthlyPaymentPoint[] = [];
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-indexed

  for (let i = monthCount - 1; i >= 0; i--) {
    const d = new Date(y, m - i, 1);
    const key = monthKey(d);
    points.push({
      key,
      label: d.toLocaleDateString(locale, { month: "short" }),
      amount: 0,
    });
  }

  const index = new Map(points.map((p, i) => [p.key, i]));
  for (const p of payments) {
    if (p.currency !== currency) continue;
    const key = monthKey(new Date(p.date));
    const idx = index.get(key);
    if (idx == null) continue;
    points[idx].amount += p.amount;
  }
  return points;
}
