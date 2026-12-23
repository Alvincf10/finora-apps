import { Transaction } from "@/models/Transaction";
import { Budget } from "@/models/Budget";
import { Category } from "@/models/Category";
import { Account } from "@/models/Account";
import { formatMoney, percent } from "@/lib/money";
import {
  changePercent,
  formatExpenseWowWaLabel,
} from "@/lib/financial/change-pct";
import {
  isCuttableCategory,
  meanPositive,
} from "@/lib/financial/phase2-math";
import { getCreditCardsForUser } from "@/lib/financial/credit-cards";
import {
  getPayCycleBounds,
  getUserPaydayDay,
} from "@/lib/financial/pay-cycle";
import {
  allocateWeeklyEnvelopesFromCc,
  remainingCalendarWeeks,
  sumDebitModeCcHeadroom,
  type CcWeeklyEnvelopeName,
} from "@/lib/financial/weekly-cc-envelopes";
import type { Currency } from "@/types";

/** Lifestyle envelopes we always surface in next-week advice. */
export const WEEKLY_ENVELOPE_NAMES = [
  "Food",
  "Entertainment",
  "Relationship",
] as const;

export {
  changePercent,
  formatChangePct,
  formatExpenseWowWaLabel,
} from "@/lib/financial/change-pct";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const WOW_PCT_THRESHOLD = 20;
const PACE_OVER = 100;
const PACE_WARN = 80;

export type WeeklyOverSignal = "PACE_OVER" | "PACE_WARN" | "WOW";

export type WeeklyTopItem = {
  label: string;
  amount: number;
};

export type WeeklyCategoryRow = {
  categoryId: string;
  categoryName: string;
  weekAmount: number;
  prevWeekAmount: number;
  /** null = no prior-week baseline */
  wowChangePercent: number | null;
  budgetAmount: number | null;
  weeklyAllotment: number | null;
  paceUtilization: number | null;
  signals: WeeklyOverSignal[];
  classification: string;
  nature: string;
  cuttable: boolean;
  /** Top 3 largest transactions in this category this week */
  topItems: WeeklyTopItem[];
};

export type WeeklyAdvice = {
  categoryId: string | null;
  categoryName: string;
  message: string;
  dailyCap: number | null;
  /**
   * Weekly spending target implied by this advice.
   * Used to auto-create pay-period budgets. Null = pacing tip only (no new cap).
   */
  suggestedWeeklyAmount: number | null;
  priority: "HIGH" | "MEDIUM" | "LOW";
};

export type WeeklyTrendPoint = {
  offset: number;
  label: string;
  shortLabel: string;
  expenses: number;
};

export type WeeklyReview = {
  offset: number;
  label: string;
  start: string;
  end: string;
  expenses: number;
  prevExpenses: number;
  /** null = no prior-week baseline */
  expenseChangePercent: number | null;
  topCategories: Array<{
    categoryId: string;
    categoryName: string;
    amount: number;
    topItems: WeeklyTopItem[];
  }>;
  /** All categories with spend/signals this week (for breakdown table). */
  categories: WeeklyCategoryRow[];
  overCategories: WeeklyCategoryRow[];
  advice: WeeklyAdvice[];
  currency: Currency;
  daysLeftInMonth: number;
  /** Calendar range for remaining days context (e.g. "21 Des – 31 Des 2026"). */
  remainingDaysRange: string | null;
  /**
   * Month-to-date spend vs sum of monthly category budgets (0–100+).
   * Null when no budgets exist for the week’s month.
   */
  budgetPacePercent: number | null;
  /** Last 4 weeks ending at the selected week (oldest → newest). */
  weekTrend: WeeklyTrendPoint[];
  /**
   * When debitMode CC exists: remaining available credit that funds next-week
   * envelopes. Null = no debitMode card (history fallback).
   */
  ccHeadroom: number | null;
  /** Weekly burn pool = ccHeadroom / weeks left in pay cycle. */
  weeklyCcPool: number | null;
};

export function jakartaParts(date = new Date()) {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  };
}

/** Instant corresponding to 00:00:00 Asia/Jakarta on the given calendar day. */
function jakartaMidnight(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0) - WIB_OFFSET_MS);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Monday–Sunday bounds in Asia/Jakarta. offset 0 = current week, -1 = previous. */
export function getWeekBounds(weekOffset: number, now = new Date()) {
  const p = jakartaParts(now);
  const daysFromMonday = p.weekday === 0 ? 6 : p.weekday - 1;
  const mondayAnchor = new Date(
    Date.UTC(p.year, p.month - 1, p.day - daysFromMonday + weekOffset * 7)
  );
  const y = mondayAnchor.getUTCFullYear();
  const m = mondayAnchor.getUTCMonth() + 1;
  const d = mondayAnchor.getUTCDate();
  const start = jakartaMidnight(y, m, d);
  const sunday = new Date(Date.UTC(y, m - 1, d + 6));
  const end = new Date(
    jakartaMidnight(
      sunday.getUTCFullYear(),
      sunday.getUTCMonth() + 1,
      sunday.getUTCDate()
    ).getTime() +
      24 * 60 * 60 * 1000 -
      1
  );
  const label = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}–${String(
    sunday.getUTCDate()
  ).padStart(2, "0")}/${String(sunday.getUTCMonth() + 1).padStart(2, "0")}/${sunday.getUTCFullYear()}`;
  return { start, end, label, year: y, month: m, mondayDay: d };
}

function materialFloor(currency: Currency): number {
  return currency === "IDR" ? 50_000 : 500;
}

type WeekExpenseAgg = {
  byCategory: Map<string, number>;
  fixedByCategory: Map<string, number>;
  topByCategory: Map<string, WeeklyTopItem[]>;
};

function txLabel(tx: {
  description?: string | null;
  merchant?: string | null;
}): string {
  const desc = (tx.description ?? "").trim();
  const merchant = (tx.merchant ?? "").trim();
  if (desc && merchant && desc.toLowerCase() !== merchant.toLowerCase()) {
    return `${desc} · ${merchant}`;
  }
  return desc || merchant || "Tanpa deskripsi";
}

function isFixedCostItemLabel(label: string): boolean {
  return label.toLowerCase().startsWith("fixed cost:");
}

async function aggregateWeekExpenses(
  userId: string,
  start: Date,
  end: Date
): Promise<WeekExpenseAgg> {
  const txs = await Transaction.find({
    userId,
    type: "EXPENSE",
    date: { $gte: start, $lte: end },
  }).lean();

  const byCategory = new Map<string, number>();
  const fixedByCategory = new Map<string, number>();
  const itemsByCategory = new Map<string, WeeklyTopItem[]>();

  for (const tx of txs) {
    const key = tx.categoryId?.toString() ?? "uncategorized";
    byCategory.set(key, (byCategory.get(key) ?? 0) + tx.amount);
    if (tx.fixedCostId) {
      fixedByCategory.set(
        key,
        (fixedByCategory.get(key) ?? 0) + tx.amount
      );
    }
    const list = itemsByCategory.get(key) ?? [];
    list.push({ label: txLabel(tx), amount: tx.amount });
    itemsByCategory.set(key, list);
  }

  const topByCategory = new Map<string, WeeklyTopItem[]>();
  for (const [key, list] of itemsByCategory) {
    topByCategory.set(
      key,
      [...list].sort((a, b) => b.amount - a.amount).slice(0, 3)
    );
  }

  return { byCategory, fixedByCategory, topByCategory };
}

/**
 * Concrete next-week cut suggestion for a discretionary category spike.
 * Pure — same inputs → same message.
 */
export function buildWeeklyCutAdvice(input: {
  categoryName: string;
  weekAmount: number;
  prevWeekAmount: number;
  topItems: WeeklyTopItem[];
  currency: Currency;
}): { message: string; nextWeekTarget: number } {
  const { categoryName, weekAmount, prevWeekAmount, currency } = input;
  const discretionaryItems = input.topItems.filter(
    (i) => !isFixedCostItemLabel(i.label)
  );
  const cutBase =
    prevWeekAmount > 0
      ? Math.max(0, weekAmount - prevWeekAmount)
      : Math.round(weekAmount * 0.3);
  const suggestedCut = Math.min(weekAmount, cutBase);
  const nextWeekTarget = Math.max(0, weekAmount - suggestedCut);

  if (suggestedCut <= 0) {
    return {
      message: `${categoryName}: jaga di sekitar ${formatMoney(weekAmount, currency)} minggu depan.`,
      nextWeekTarget: weekAmount,
    };
  }

  const focus = discretionaryItems
    .slice(0, 2)
    .map((i) => i.label)
    .join(", ");
  const focusPart = focus ? ` Utamakan tahan: ${focus}.` : "";

  return {
    message: `${categoryName}: target minggu depan max ~${formatMoney(nextWeekTarget, currency)} (kurang ~${formatMoney(suggestedCut, currency)}).${focusPart}`,
    nextWeekTarget,
  };
}

function roundEnvelopeAmount(amount: number): number {
  if (amount <= 0) return 0;
  if (amount >= 500_000) return Math.round(amount / 50_000) * 50_000;
  return Math.round(amount / 25_000) * 25_000;
}

function envelopeBounds(categoryName: string): { floor: number; cap: number } {
  const n = categoryName.toLowerCase();
  if (n.includes("food") || n.includes("makan")) {
    return { floor: 250_000, cap: 450_000 };
  }
  if (n.includes("entertainment") || n.includes("hiburan")) {
    return { floor: 100_000, cap: 250_000 };
  }
  if (n.includes("relationship") || n.includes("relasi")) {
    return { floor: 75_000, cap: 200_000 };
  }
  return { floor: 100_000, cap: 400_000 };
}

/**
 * Suggest a weekly spending envelope from recent week totals (newest last).
 */
export function suggestWeeklyEnvelopeBudget(input: {
  categoryName: string;
  weekAmounts: number[];
}): number {
  const { categoryName, weekAmounts } = input;
  const { floor, cap } = envelopeBounds(categoryName);
  const latest = weekAmounts[weekAmounts.length - 1] ?? 0;
  const prior = weekAmounts.slice(0, -1).filter((v) => v > 0);
  const positive = weekAmounts.filter((v) => v > 0);

  if (positive.length === 0) {
    return roundEnvelopeAmount((floor + cap) / 2);
  }

  const baseline =
    prior.length > 0 ? meanPositive(prior) : meanPositive(positive);

  let target: number;
  if (latest > baseline * 1.15 && prior.length > 0) {
    const lean = Math.min(...prior);
    target = (baseline + lean) / 2;
  } else if (latest > 0 && latest < baseline * 0.85) {
    // Already lean this week — keep near current, don't rebound hard.
    target = Math.min(cap, Math.max(latest, floor));
  } else if (latest > 0) {
    target = Math.min(latest, baseline) * 0.95;
  } else {
    target = baseline * 0.9;
  }

  target = Math.min(cap, Math.max(floor, target));
  return roundEnvelopeAmount(target);
}

export function buildWeeklyEnvelopeAdvice(input: {
  categoryName: string;
  displayName: string;
  weekAmount: number;
  weekAmounts: number[];
  currency: Currency;
  /** When set (including 0), skip history suggestion — CC headroom path. */
  forcedAmount?: number | null;
  source?: "cc_headroom" | "history";
}): { amount: number; message: string } {
  const amount =
    input.forcedAmount != null
      ? Math.max(0, Math.round(input.forcedAmount))
      : suggestWeeklyEnvelopeBudget({
          categoryName: input.categoryName,
          weekAmounts: input.weekAmounts,
        });
  const daily = Math.round(amount / 7);
  const vsThis =
    input.weekAmount > 0 ? input.weekAmount - amount : 0;
  const trimPart =
    vsThis > 0
      ? ` (minggu ini ${formatMoney(input.weekAmount, input.currency)} → hemat ~${formatMoney(vsThis, input.currency)})`
      : "";

  if (input.source === "cc_headroom") {
    if (amount <= 0) {
      return {
        amount: 0,
        message: `${input.displayName}: sisa limit CC habis — budget minggu depan ${formatMoney(0, input.currency)}. Debit/QRIS hanya backup darurat.`,
      };
    }
    return {
      amount,
      message: `${input.displayName}: budget minggu depan ${formatMoney(amount, input.currency)} dari sisa limit CC (~${formatMoney(daily, input.currency)}/hari)${trimPart}. Debit/QRIS cadangan saja.`,
    };
  }

  return {
    amount,
    message: `${input.displayName}: budget minggu depan ${formatMoney(amount, input.currency)} (~${formatMoney(daily, input.currency)}/hari)${trimPart}.`,
  };
}

async function sumExpensesByCategory(
  userId: string,
  start: Date,
  end: Date
): Promise<Map<string, number>> {
  const { byCategory } = await aggregateWeekExpenses(userId, start, end);
  return byCategory;
}

function totalOf(map: Map<string, number>) {
  let sum = 0;
  for (const v of map.values()) sum += v;
  return sum;
}

const MONTH_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

/** Compact week label for charts (Jakarta calendar days). */
export function shortWeekLabel(start: Date, end: Date): string {
  const s = jakartaParts(start);
  const e = jakartaParts(new Date(end.getTime() - 1));
  const sm = MONTH_SHORT_ID[s.month - 1];
  const em = MONTH_SHORT_ID[e.month - 1];
  if (s.month === e.month && s.year === e.year) {
    return `${s.day}–${e.day} ${em}`;
  }
  return `${s.day} ${sm}–${e.day} ${em}`;
}

function remainingDaysRangeLabel(
  daysLeft: number,
  now = new Date()
): string | null {
  if (daysLeft <= 0) return null;
  const p = jakartaParts(now);
  const dim = daysInMonth(p.year, p.month);
  const fromDay = Math.min(p.day + 1, dim);
  const sm = MONTH_SHORT_ID[p.month - 1];
  return `${fromDay} ${sm} – ${dim} ${sm} ${p.year}`;
}

export async function getWeeklyReview(
  userId: string,
  weekOffset = 0,
  now = new Date()
): Promise<WeeklyReview> {
  const week = getWeekBounds(weekOffset, now);
  const prev = getWeekBounds(weekOffset - 1, now);
  const prev2 = getWeekBounds(weekOffset - 2, now);

  const prev3 = getWeekBounds(weekOffset - 3, now);

  const [
    weekAgg,
    prevByCat,
    prev2ByCat,
    prev3ByCat,
    accounts,
    paydayDay,
    cards,
  ] = await Promise.all([
    aggregateWeekExpenses(userId, week.start, week.end),
    sumExpensesByCategory(userId, prev.start, prev.end),
    sumExpensesByCategory(userId, prev2.start, prev2.end),
    sumExpensesByCategory(userId, prev3.start, prev3.end),
    Account.find({ userId, isActive: true }).lean(),
    getUserPaydayDay(userId),
    getCreditCardsForUser(userId),
  ]);
  const weekByCat = weekAgg.byCategory;
  const weekFixedByCat = weekAgg.fixedByCategory;
  const weekTopItems = weekAgg.topByCategory;

  const currency = (accounts[0]?.currency as Currency) ?? "IDR";
  const expenses = totalOf(weekByCat);
  const prevExpenses = totalOf(prevByCat);

  const { hasDebitMode, ccHeadroom } = sumDebitModeCcHeadroom(cards);
  const cycle = getPayCycleBounds(paydayDay, now);
  // Advice targets the week after the reviewed week.
  const nextWeek = getWeekBounds(weekOffset + 1, now);
  const weeksLeft = remainingCalendarWeeks(nextWeek.start, cycle.end);

  // Budgets for the month of this week's Monday
  const budgets = await Budget.find({
    userId,
    year: week.year,
    month: week.month,
  }).lean();
  const budgetByCat = new Map(
    budgets.map((b) => [b.categoryId.toString(), b.amount as number])
  );

  const categoryIds = [
    ...new Set([...weekByCat.keys(), ...prevByCat.keys(), ...budgetByCat.keys()]),
  ].filter((id) => id !== "uncategorized");

  const categories = await Category.find({ _id: { $in: categoryIds } }).lean();
  const catMeta = new Map(
    categories.map((c) => [
      c._id.toString(),
      {
        name: c.name as string,
        classification: (c.classification as string) ?? "UNKNOWN",
        nature: (c.nature as string) ?? "UNKNOWN",
      },
    ])
  );

  const dim = daysInMonth(week.year, week.month);
  // Days of this week that fall in the budget month
  let daysInWeekInMonth = 0;
  for (let i = 0; i < 7; i++) {
    const day = new Date(Date.UTC(week.year, week.month - 1, week.mondayDay + i));
    if (day.getUTCMonth() + 1 === week.month) daysInWeekInMonth += 1;
  }

  const jakartaNow = jakartaParts(now);
  const daysLeftInMonth = Math.max(
    0,
    daysInMonth(jakartaNow.year, jakartaNow.month) - jakartaNow.day
  );

  const floor = materialFloor(currency);
  const rows: WeeklyCategoryRow[] = [];

  const allIds = new Set([
    ...weekByCat.keys(),
    ...[...budgetByCat.keys()].filter((id) => weekByCat.has(id) || prevByCat.has(id)),
  ]);

  for (const categoryId of allIds) {
    const meta = catMeta.get(categoryId) ?? {
      name: categoryId === "uncategorized" ? "Uncategorized" : "Unknown",
      classification: "UNKNOWN",
      nature: "UNKNOWN",
    };
    const weekAmount = weekByCat.get(categoryId) ?? 0;
    const prevWeekAmount = prevByCat.get(categoryId) ?? 0;
    const wowChangePercent = changePercent(weekAmount, prevWeekAmount);
    const budgetAmount = budgetByCat.get(categoryId) ?? null;
    const weeklyAllotment =
      budgetAmount != null && daysInWeekInMonth > 0
        ? Math.round((budgetAmount * daysInWeekInMonth) / dim)
        : null;
    const paceUtilization =
      weeklyAllotment != null && weeklyAllotment > 0
        ? percent(weekAmount, weeklyAllotment)
        : null;

    const signals: WeeklyOverSignal[] = [];
    if (paceUtilization != null) {
      if (paceUtilization >= PACE_OVER) signals.push("PACE_OVER");
      else if (paceUtilization >= PACE_WARN) signals.push("PACE_WARN");
    }
    if (
      wowChangePercent != null &&
      wowChangePercent >= WOW_PCT_THRESHOLD &&
      weekAmount - prevWeekAmount >= floor
    ) {
      signals.push("WOW");
    } else if (prevWeekAmount <= 0 && weekAmount >= floor * 2) {
      // New material spend with no prior-week baseline
      signals.push("WOW");
    }

    if (weekAmount === 0 && signals.length === 0) continue;

    const fixedShare =
      weekAmount > 0
        ? (weekFixedByCat.get(categoryId) ?? 0) / weekAmount
        : 0;
    const cuttable =
      isCuttableCategory(meta.name, meta.classification, meta.nature) &&
      fixedShare < 0.5;

    rows.push({
      categoryId,
      categoryName: meta.name,
      weekAmount,
      prevWeekAmount,
      wowChangePercent,
      budgetAmount,
      weeklyAllotment,
      paceUtilization,
      signals,
      classification: meta.classification,
      nature: meta.nature,
      cuttable,
      topItems: weekTopItems.get(categoryId) ?? [],
    });
  }

  rows.sort((a, b) => b.weekAmount - a.weekAmount);

  const overCategories = rows.filter((r) => r.signals.length > 0);

  // Month-to-date spent for daily cap advice
  const monthStart = jakartaMidnight(week.year, week.month, 1);
  const monthEnd = new Date(
    jakartaMidnight(week.year, week.month, dim).getTime() +
      24 * 60 * 60 * 1000 -
      1
  );
  const mtdByCat = await sumExpensesByCategory(userId, monthStart, monthEnd);

  const advice: WeeklyAdvice[] = [];

  const displayNameFor = (name: string) => {
    const n = name.toLowerCase();
    if (n === "food") return "Makan (Food)";
    if (n === "entertainment") return "Entertainment";
    if (n === "relationship") return "Relationship";
    return name;
  };

  // Resolve envelope categories even when there was no spend this week.
  const envelopeCats = await Category.find({
    userId,
    type: "EXPENSE",
    isActive: { $ne: false },
    name: {
      $in: WEEKLY_ENVELOPE_NAMES.map((n) => new RegExp(`^${n}$`, "i")),
    },
  })
    .select("_id name")
    .lean();
  const envelopeIdByName = new Map(
    envelopeCats.map((c) => [String(c.name).toLowerCase(), c._id.toString()])
  );

  // Recent mix for CC split (reviewed week preferred; fall back across 3 weeks).
  const recentWeekAmounts = {} as Partial<
    Record<CcWeeklyEnvelopeName, number>
  >;
  for (const envelopeName of WEEKLY_ENVELOPE_NAMES) {
    const row = rows.find(
      (r) => r.categoryName.toLowerCase() === envelopeName.toLowerCase()
    );
    const categoryId =
      row?.categoryId ??
      envelopeIdByName.get(envelopeName.toLowerCase()) ??
      null;
    const weekAmount = row?.weekAmount ?? 0;
    const prevAmount = row?.prevWeekAmount ?? 0;
    const prev2Amount = categoryId ? (prev2ByCat.get(categoryId) ?? 0) : 0;
    recentWeekAmounts[envelopeName] =
      weekAmount > 0
        ? weekAmount
        : prevAmount > 0
          ? prevAmount
          : prev2Amount;
  }

  const ccAlloc = hasDebitMode
    ? allocateWeeklyEnvelopesFromCc({
        ccHeadroom,
        remainingWeeks: weeksLeft,
        recentWeekAmounts,
      })
    : null;

  // Always lead with Food / Entertainment / Relationship weekly envelopes.
  // Prefer CC headroom when a debitMode card exists; else history floors/caps.
  for (const envelopeName of WEEKLY_ENVELOPE_NAMES) {
    const row = rows.find(
      (r) => r.categoryName.toLowerCase() === envelopeName.toLowerCase()
    );
    const categoryId =
      row?.categoryId ??
      envelopeIdByName.get(envelopeName.toLowerCase()) ??
      null;
    const weekAmount = row?.weekAmount ?? 0;
    const prevAmount = row?.prevWeekAmount ?? 0;
    const prev2Amount = categoryId ? (prev2ByCat.get(categoryId) ?? 0) : 0;
    const envelope = buildWeeklyEnvelopeAdvice({
      categoryName: envelopeName,
      displayName: displayNameFor(envelopeName),
      weekAmount,
      weekAmounts: [prev2Amount, prevAmount, weekAmount],
      currency,
      forcedAmount: ccAlloc ? ccAlloc.amounts[envelopeName] : null,
      source: ccAlloc ? "cc_headroom" : "history",
    });
    advice.push({
      categoryId,
      categoryName: envelopeName,
      message: envelope.message,
      dailyCap: Math.round(envelope.amount / 7),
      suggestedWeeklyAmount: envelope.amount,
      priority: "HIGH",
    });
  }

  const adviceRank = (row: WeeklyCategoryRow) => {
    const disc = row.classification === "DISCRETIONARY" ? 0 : 1;
    return disc;
  };
  const cutTargets = overCategories
    .filter((r) => r.cuttable && r.signals.includes("PACE_OVER"))
    .sort((a, b) => {
      const p = adviceRank(a) - adviceRank(b);
      if (p !== 0) return p;
      return b.weekAmount - a.weekAmount;
    });

  for (const row of cutTargets.slice(0, 3)) {
    if (row.budgetAmount == null) continue;
    if (advice.some((a) => a.categoryId === row.categoryId)) continue;
    const mtd = mtdByCat.get(row.categoryId) ?? 0;
    const remaining = Math.max(0, row.budgetAmount - mtd);
    const days = Math.max(1, daysLeftInMonth || 7);
    const dailyCap = Math.round(remaining / days);
    advice.push({
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      message:
        dailyCap > 0
          ? `Tahan ${row.categoryName}: max ${formatMoney(dailyCap, currency)}/hari sisa bulan (sisa budget ${formatMoney(remaining, currency)}).`
          : `${row.categoryName} sudah habis budget bulan ini — tahan belanja hepi di kategori ini minggu depan.`,
      dailyCap: dailyCap > 0 ? dailyCap : 0,
      // Already has a period budget — pacing tip only, do not invent a new cap.
      suggestedWeeklyAmount: null,
      priority: row.classification === "DISCRETIONARY" ? "HIGH" : "MEDIUM",
    });
  }

  const wowOnly = overCategories
    .filter(
      (r) =>
        r.cuttable &&
        r.signals.includes("WOW") &&
        !r.signals.includes("PACE_OVER")
    )
    .sort((a, b) => {
      const p = adviceRank(a) - adviceRank(b);
      if (p !== 0) return p;
      return b.weekAmount - a.weekAmount;
    });
  for (const row of wowOnly.slice(0, 2)) {
    if (advice.some((a) => a.categoryId === row.categoryId)) continue;
    const cut = buildWeeklyCutAdvice({
      categoryName: row.categoryName,
      weekAmount: row.weekAmount,
      prevWeekAmount: row.prevWeekAmount,
      topItems: row.topItems,
      currency,
    });
    advice.push({
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      message: cut.message,
      dailyCap: Math.round(cut.nextWeekTarget / 7),
      suggestedWeeklyAmount: cut.nextWeekTarget,
      priority: row.classification === "DISCRETIONARY" ? "HIGH" : "MEDIUM",
    });
  }

  const totalMonthlyBudget = budgets.reduce(
    (sum, b) => sum + (b.amount as number),
    0
  );
  const mtdExpenses = totalOf(mtdByCat);
  const budgetPacePercent =
    totalMonthlyBudget > 0 ? percent(mtdExpenses, totalMonthlyBudget) : null;

  const weekTrendBounds = [prev3, prev2, prev, week];
  const weekTrendTotals = [
    totalOf(prev3ByCat),
    totalOf(prev2ByCat),
    prevExpenses,
    expenses,
  ];
  const weekTrend: WeeklyTrendPoint[] = weekTrendBounds.map((bounds, i) => ({
    offset: weekOffset - (3 - i),
    label: bounds.label,
    shortLabel: shortWeekLabel(bounds.start, bounds.end),
    expenses: weekTrendTotals[i] ?? 0,
  }));

  return {
    offset: weekOffset,
    label: week.label,
    start: week.start.toISOString(),
    end: week.end.toISOString(),
    expenses,
    prevExpenses,
    expenseChangePercent: changePercent(expenses, prevExpenses),
    topCategories: rows.slice(0, 5).map((r) => ({
      categoryId: r.categoryId,
      categoryName: r.categoryName,
      amount: r.weekAmount,
      topItems: r.topItems,
    })),
    categories: rows,
    overCategories,
    advice: advice.slice(0, 6),
    currency,
    daysLeftInMonth,
    remainingDaysRange: remainingDaysRangeLabel(daysLeftInMonth, now),
    budgetPacePercent,
    weekTrend,
    ccHeadroom: hasDebitMode ? ccHeadroom : null,
    weeklyCcPool: ccAlloc ? ccAlloc.weeklyPool : null,
  };
}

/** Compact WhatsApp body (keep under ~1.5k chars). */
export function formatWeeklyReportWaText(review: WeeklyReview): string {
  const c = review.currency;
  const lines: string[] = [];
  // Must NOT start with "Finora " — that is the WA command prefix and
  // fromMe echoes would re-trigger parseWeeklyReportQuery in a loop.
  lines.push(`Vira · Report minggu ${review.label}`);
  lines.push(
    `Pengeluaran: ${formatMoney(review.expenses, c)} (${formatExpenseWowWaLabel(review.expenseChangePercent)})`
  );
  if (review.ccHeadroom != null && review.weeklyCcPool != null) {
    lines.push(
      `Sisa limit CC: ${formatMoney(review.ccHeadroom, c)} → pool minggu ~${formatMoney(review.weeklyCcPool, c)} (debit/QRIS cadangan)`
    );
  }

  const overs = review.overCategories.slice(0, 5);
  if (overs.length === 0) {
    lines.push("");
    lines.push("Tidak ada kategori over pace/naik.");
  } else {
    lines.push("");
    lines.push("Over / waspada:");
    for (const row of overs) {
      const tags = row.signals
        .map((s) =>
          s === "PACE_OVER" ? "pace!" : s === "PACE_WARN" ? "pace~" : "naik"
        )
        .join(",");
      lines.push(
        `• ${row.categoryName} ${formatMoney(row.weekAmount, c)} [${tags}]`
      );
      for (const item of row.topItems.slice(0, 3)) {
        lines.push(
          `  – ${item.label}: ${formatMoney(item.amount, c)}`
        );
      }
    }
  }

  if (review.advice.length > 0) {
    lines.push("");
    lines.push("Saran minggu depan:");
    for (const a of review.advice.slice(0, 4)) {
      lines.push(`• ${a.message}`);
    }
  }

  let text = lines.join("\n");
  if (text.length > 1500) {
    text = text.slice(0, 1490) + "…";
  }
  return text;
}

/** Detect pull commands like "report minggu", "rekap minggu". */
export function parseWeeklyReportQuery(text: string): boolean {
  const raw = text.trim();
  if (!raw) return false;
  // Bot report / help bodies are multi-line or long — only short pull commands.
  if (raw.includes("\n") || raw.length > 80) return false;
  const t = raw.toLowerCase().replace(/\s+/g, " ");
  if (
    /\b(report|rekap|laporan|ringkasan)\b/.test(t) &&
    /\b(minggu|weekly|pekan)\b/.test(t)
  ) {
    return true;
  }
  if (t === "mingguan" || t === "weekly" || t === "weekly report") return true;
  return false;
}

/**
 * Sunday from 20:00 Asia/Jakarta until midnight — wrap-up before the new week.
 * Catch-up after 20:00 is safe because lastWeeklyReportWeekKey dedupes.
 */
export function isWeeklyReportCronWindow(now = new Date()): boolean {
  const p = jakartaParts(now);
  return p.weekday === 0 && p.hour >= 20;
}

export function weeklyReportWeekKey(now = new Date()): string {
  const { year, month, mondayDay } = getWeekBounds(0, now);
  return `${year}-${String(month).padStart(2, "0")}-${String(mondayDay).padStart(2, "0")}`;
}
