import { endOfDay, startOfDay } from "date-fns";
import { sanitizeSearchQuery } from "@/lib/escape-regex";
import { changePercent } from "@/lib/financial/change-pct";
import { Transaction } from "@/models/Transaction";

export type TxListFilterInput = {
  userId: string;
  q?: string | null;
  type?: string;
  accountId?: string;
  categoryId?: string;
  from?: string | null;
  to?: string | null;
};

export type TxPeriodSummary = {
  income: number;
  expense: number;
  transfer: number;
  transferCount: number;
  count: number;
  incomeChangePercent: number | null;
  expenseChangePercent: number | null;
};

const TX_TYPES = new Set(["INCOME", "EXPENSE", "TRANSFER"]);

const AMOUNT_ONLY_RE = /^([\d.]+)(rb|ribu|k|jt|juta|m)?$/i;

/** Parse amount-only search like "15000", "15.000", "15k", "15rb". */
export function parseAmountSearchQuery(q: string): number | null {
  const trimmed = q.trim().toLowerCase();
  if (!trimmed) return null;

  const compact = trimmed.replace(/\s/g, "").replace(/,/g, ".");
  const match = compact.match(AMOUNT_ONLY_RE);
  if (!match) return null;
  const raw = match[1] ?? "";
  const unit = (match[2] ?? "").toLowerCase();
  let n: number;
  if (raw.includes(".")) {
    const parts = raw.split(".");
    if (parts.length === 2 && (parts[1]?.length ?? 0) === 3 && !unit) {
      n = Number(parts.join(""));
    } else {
      n = Number(raw);
    }
  } else {
    n = Number(raw);
  }
  if (!Number.isFinite(n) || n < 0) return null;
  if (unit === "rb" || unit === "ribu" || unit === "k") n *= 1_000;
  if (unit === "jt" || unit === "juta" || unit === "m") n *= 1_000_000;
  return Math.round(n);
}

export function buildTransactionListFilter(input: TxListFilterInput) {
  const filter: Record<string, unknown> = { userId: input.userId };
  const type =
    input.type && TX_TYPES.has(input.type) ? input.type : undefined;
  if (type) filter.type = type;
  if (input.accountId) filter.accountId = input.accountId;
  if (input.categoryId) filter.categoryId = input.categoryId;

  if (input.from || input.to) {
    filter.date = {
      ...(input.from ? { $gte: startOfDay(new Date(input.from)) } : {}),
      ...(input.to ? { $lte: endOfDay(new Date(input.to)) } : {}),
    };
  }

  const q = sanitizeSearchQuery(input.q ?? null);
  if (q) {
    const or: Record<string, unknown>[] = [
      { description: { $regex: q, $options: "i" } },
      { merchant: { $regex: q, $options: "i" } },
      { notes: { $regex: q, $options: "i" } },
    ];
    const amount = parseAmountSearchQuery(q);
    if (amount != null) {
      or.push({ amount });
    }
    filter.$or = or;
  }

  // Hide transfer IN legs from default list to avoid double-counting UX
  if (!type) {
    filter.$and = [
      {
        $or: [
          { type: { $ne: "TRANSFER" } },
          { transferDirection: "OUT" },
          { transferDirection: { $exists: false } },
        ],
      },
    ];
  } else if (type === "TRANSFER") {
    filter.$and = [
      {
        $or: [
          { transferDirection: "OUT" },
          { transferDirection: { $exists: false } },
        ],
      },
    ];
  }

  return filter;
}

/**
 * `find()` casts string ids to ObjectId, but `aggregate()` does not.
 * Without this, the list can show rows while the KPI summary stays at 0.
 */
export function castTransactionFilter(filter: Record<string, unknown>) {
  return Transaction.find(filter).cast() as Record<string, unknown>;
}

async function aggregateTotals(filter: Record<string, unknown>) {
  const rows = await Transaction.aggregate<{
    _id: string;
    total: number;
    count: number;
  }>([
    { $match: castTransactionFilter(filter) },
    {
      $group: {
        _id: "$type",
        total: { $sum: "$amount" },
        count: { $sum: 1 },
      },
    },
  ]);

  let income = 0;
  let expense = 0;
  let transfer = 0;
  let transferCount = 0;
  let count = 0;
  for (const row of rows) {
    count += row.count;
    if (row._id === "INCOME") income = row.total;
    else if (row._id === "EXPENSE") expense = row.total;
    else if (row._id === "TRANSFER") {
      transfer = row.total;
      transferCount = row.count;
    }
  }
  return { income, expense, transfer, transferCount, count };
}

function shiftRange(
  from: string | null | undefined,
  to: string | null | undefined
): { from: string; to: string } | null {
  if (!from || !to) return null;
  const start = startOfDay(new Date(from));
  const end = endOfDay(new Date(to));
  const duration = end.getTime() - start.getTime();
  if (duration < 0) return null;
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - duration);
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from: iso(prevStart), to: iso(prevEnd) };
}

export async function getTransactionPeriodSummary(
  input: TxListFilterInput
): Promise<TxPeriodSummary> {
  const filter = buildTransactionListFilter(input);
  const current = await aggregateTotals(filter);

  const prevRange = shiftRange(input.from, input.to);
  let incomeChangePercent: number | null = null;
  let expenseChangePercent: number | null = null;
  if (prevRange) {
    const prev = await aggregateTotals(
      buildTransactionListFilter({
        ...input,
        from: prevRange.from,
        to: prevRange.to,
      })
    );
    incomeChangePercent = changePercent(current.income, prev.income);
    expenseChangePercent = changePercent(current.expense, prev.expense);
  }

  return {
    ...current,
    incomeChangePercent,
    expenseChangePercent,
  };
}
