import { WeeklyBudget } from "@/models/WeeklyBudget";
import { Category } from "@/models/Category";
import { Transaction } from "@/models/Transaction";
import { Account } from "@/models/Account";
import { User } from "@/models/User";
import {
  getWeekBounds,
  jakartaParts,
} from "@/lib/financial/weekly-review";
import { percent } from "@/lib/money";
import { resolveReportingCurrency } from "@/lib/financial/metrics/compute-summary";
import type { Currency } from "@/types";

export function weekKeyFromBounds(week: {
  year: number;
  month: number;
  mondayDay: number;
}): string {
  return `${week.year}-${String(week.month).padStart(2, "0")}-${String(week.mondayDay).padStart(2, "0")}`;
}

export type WeeklyBudgetRow = {
  id: string;
  categoryId: string;
  categoryName: string;
  budgetAmount: number;
  actualAmount: number;
  remainingAmount: number;
  utilizationPercentage: number;
  currency: Currency;
  overBudget: boolean;
  warnBudget: boolean;
};

export type WeeklyDailySpend = {
  /** ISO date YYYY-MM-DD (Jakarta calendar day) */
  date: string;
  /** Short weekday label, e.g. Sen / Mon */
  label: string;
  amount: number;
};

const DAY_LABELS_ID = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;

/** Aggregate EXPENSE amounts into Mon–Sun buckets for a week starting at `weekStart`. */
export function aggregateWeeklyDailySpend(
  expenses: Array<{ date: Date; amount: number }>,
  weekStart: Date
): WeeklyDailySpend[] {
  const amounts = Array.from({ length: 7 }, () => 0);
  const startMs = weekStart.getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  for (const tx of expenses) {
    const dayIndex = Math.floor((tx.date.getTime() - startMs) / dayMs);
    if (dayIndex >= 0 && dayIndex < 7) {
      amounts[dayIndex] += tx.amount;
    }
  }

  return amounts.map((amount, i) => {
    const day = new Date(startMs + i * dayMs);
    const p = jakartaParts(day);
    return {
      date: `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`,
      label: DAY_LABELS_ID[i],
      amount,
    };
  });
}

export async function getWeeklyBudgetOverview(
  userId: string,
  weekOffset = 0,
  now = new Date()
): Promise<{
  items: WeeklyBudgetRow[];
  weekKey: string;
  label: string;
  start: string;
  end: string;
  offset: number;
  currency: Currency;
  dailySpend: WeeklyDailySpend[];
  totals: {
    budget: number;
    spent: number;
    remaining: number;
  };
}> {
  const week = getWeekBounds(weekOffset, now);
  const weekKey = weekKeyFromBounds(week);

  const [user, accounts, budgets] = await Promise.all([
    User.findById(userId).select("baseCurrency").lean(),
    Account.find({ userId, isActive: true }).select("currency isActive").lean(),
    WeeklyBudget.find({ userId, weekKey }).lean(),
  ]);
  const { currency } = resolveReportingCurrency({
    baseCurrency: user?.baseCurrency as Currency | undefined,
    accounts,
  });

  const scoped = budgets.filter((b) => b.currency === currency);

  const expenses = await Transaction.find({
    userId,
    type: "EXPENSE",
    currency,
    date: { $gte: week.start, $lte: week.end },
  })
    .select("categoryId amount date")
    .lean();

  const spentByCategory = new Map<string, number>();
  for (const tx of expenses) {
    if (!tx.categoryId) continue;
    const key = tx.categoryId.toString();
    spentByCategory.set(key, (spentByCategory.get(key) ?? 0) + tx.amount);
  }

  const categoryIds = scoped.map((b) => b.categoryId);
  const categories = await Category.find({ _id: { $in: categoryIds } }).lean();
  const nameMap = new Map(categories.map((c) => [c._id.toString(), c.name]));

  const items = scoped.map((budget) => {
    const categoryId = budget.categoryId.toString();
    const actualAmount = spentByCategory.get(categoryId) ?? 0;
    const remainingAmount = budget.amount - actualAmount;
    const utilizationPercentage = percent(actualAmount, budget.amount);
    return {
      id: budget._id.toString(),
      categoryId,
      categoryName: nameMap.get(categoryId) ?? "Unknown",
      budgetAmount: budget.amount as number,
      actualAmount,
      remainingAmount,
      utilizationPercentage,
      currency: budget.currency as Currency,
      overBudget: actualAmount > budget.amount,
      warnBudget: utilizationPercentage >= 80 && actualAmount <= budget.amount,
    };
  });

  items.sort((a, b) => a.categoryName.localeCompare(b.categoryName));

  const totals = {
    budget: items.reduce((s, r) => s + r.budgetAmount, 0),
    spent: items.reduce((s, r) => s + r.actualAmount, 0),
    remaining: items.reduce((s, r) => s + r.remainingAmount, 0),
  };

  const dailySpend = aggregateWeeklyDailySpend(
    expenses.map((tx) => ({
      date: tx.date as Date,
      amount: tx.amount as number,
    })),
    week.start
  );

  return {
    items,
    weekKey,
    label: week.label,
    start: week.start.toISOString(),
    end: week.end.toISOString(),
    offset: weekOffset,
    currency,
    dailySpend,
    totals,
  };
}

export async function getWeeklyBudgetSpent(
  userId: string,
  categoryId: string,
  weekOffset = 0,
  now = new Date()
): Promise<{
  weekKey: string;
  label: string;
  budgetAmount: number;
  actualAmount: number;
  utilizationPercentage: number;
  currency: Currency;
  categoryName: string;
} | null> {
  const week = getWeekBounds(weekOffset, now);
  const weekKey = weekKeyFromBounds(week);
  const budget = await WeeklyBudget.findOne({
    userId,
    weekKey,
    categoryId,
  }).lean();
  if (!budget) return null;

  const cat = await Category.findById(categoryId).select("name").lean();
  const expenses = await Transaction.find({
    userId,
    type: "EXPENSE",
    currency: budget.currency,
    categoryId,
    date: { $gte: week.start, $lte: week.end },
  })
    .select("amount")
    .lean();

  const actualAmount = expenses.reduce((s, tx) => s + tx.amount, 0);
  return {
    weekKey,
    label: week.label,
    budgetAmount: budget.amount as number,
    actualAmount,
    utilizationPercentage: percent(actualAmount, budget.amount),
    currency: budget.currency as Currency,
    categoryName: cat?.name ?? "Unknown",
  };
}
