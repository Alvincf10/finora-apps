import { ok, handleError } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { createTransactionSchema } from "@/lib/validations";
import { Transaction } from "@/models/Transaction";
import { loadIncomeSaveSuggestion } from "@/lib/financial/income-save-suggest";
import { createTransaction } from "@/lib/financial/transactions";
import {
  buildTransactionListFilter,
  getTransactionPeriodSummary,
} from "@/lib/financial/transaction-summary";
import type { Currency } from "@/types";

const TX_TYPES = new Set(["INCOME", "EXPENSE", "TRANSFER"]);

export async function GET(request: Request) {
  try {
    const { userId } = await requireUser();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q");
    const typeRaw = searchParams.get("type") ?? undefined;
    const type = typeRaw && TX_TYPES.has(typeRaw) ? typeRaw : undefined;
    const accountId = searchParams.get("accountId") ?? undefined;
    const categoryId = searchParams.get("categoryId") ?? undefined;
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const limit = Math.min(
      Math.max(Number(searchParams.get("limit") ?? 50) || 50, 1),
      200
    );
    const skip = Math.max(Number(searchParams.get("skip") ?? 0) || 0, 0);
    const wantSummary = searchParams.get("summary") !== "0";

    const filterInput = {
      userId,
      q,
      type,
      accountId,
      categoryId,
      from,
      to,
    };
    const filter = buildTransactionListFilter(filterInput);

    const [items, total, summary] = await Promise.all([
      Transaction.find(filter)
        .sort({ date: -1, createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .populate("accountId", "name currency")
        .populate("categoryId", "name type")
        .populate("counterpartyAccountId", "name"),
      Transaction.countDocuments(filter),
      wantSummary
        ? getTransactionPeriodSummary(filterInput)
        : Promise.resolve(null),
    ]);

    return ok({
      items,
      total,
      limit,
      skip,
      hasMore: skip + items.length < total,
      summary,
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const input = createTransactionSchema.parse(await request.json());
    const tx = await createTransaction(userId, input);
    const incomeSaveSuggestion = await loadIncomeSaveSuggestion(userId, {
      type: input.type,
      amount: input.amount,
      currency: input.currency as Currency,
      categoryId: input.categoryId ? String(input.categoryId) : null,
    });
    const body =
      tx && typeof (tx as { toObject?: () => unknown }).toObject === "function"
        ? (tx as { toObject: () => Record<string, unknown> }).toObject()
        : tx;
    return ok({ ...body, incomeSaveSuggestion }, 201);
  } catch (error) {
    return handleError(error);
  }
}
