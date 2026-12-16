import mongoose from "mongoose";
import { ok, handleError } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { buildPaymentMonthlySeries } from "@/lib/financial/debt-history";
import { Debt } from "@/models/Debt";
import { DebtPayment } from "@/models/DebtPayment";
import { Account } from "@/models/Account";
import type { Currency } from "@/types";

export async function GET() {
  try {
    const { userId } = await requireUser();
    const userOid = new mongoose.Types.ObjectId(userId);

    const [closedDebts, payments] = await Promise.all([
      Debt.find({
        userId,
        status: { $in: ["PAID", "CANCELLED"] },
      })
        .select({
          name: 1,
          kind: 1,
          originalAmount: 1,
          remainingAmount: 1,
          currency: 1,
          status: 1,
          dueDate: 1,
          plannedPayment: 1,
          minimumPayment: 1,
          updatedAt: 1,
          createdAt: 1,
        })
        .lean(),
      DebtPayment.find({ userId })
        .sort({ date: -1 })
        .limit(500)
        .lean(),
    ]);

    const closedIds = closedDebts.map((d) => d._id);
    const paymentDebtIds = [
      ...new Set(payments.map((p) => p.debtId.toString())),
    ];
    const allDebtIds = [
      ...new Set([
        ...closedIds.map((id) => id.toString()),
        ...paymentDebtIds,
      ]),
    ].map((id) => new mongoose.Types.ObjectId(id));

    const [relatedDebts, lastPayments, accounts] = await Promise.all([
      Debt.find({ userId, _id: { $in: allDebtIds } })
        .select({
          name: 1,
          kind: 1,
          originalAmount: 1,
          remainingAmount: 1,
          currency: 1,
          status: 1,
          plannedPayment: 1,
          minimumPayment: 1,
        })
        .lean(),
      closedIds.length === 0
        ? Promise.resolve(
            [] as Array<{ _id: mongoose.Types.ObjectId; lastPaidAt: Date }>
          )
        : DebtPayment.aggregate<{
            _id: mongoose.Types.ObjectId;
            lastPaidAt: Date;
          }>([
            {
              $match: {
                userId: userOid,
                debtId: { $in: closedIds },
              },
            },
            {
              $group: {
                _id: "$debtId",
                lastPaidAt: { $max: "$date" },
              },
            },
          ]),
      Account.find({
        userId,
        _id: {
          $in: payments
            .map((p) => p.accountId)
            .filter(Boolean) as mongoose.Types.ObjectId[],
        },
      })
        .select({ name: 1 })
        .lean(),
    ]);

    const debtById = new Map(
      relatedDebts.map((d) => [d._id.toString(), d] as const)
    );
    const accountById = new Map(
      accounts.map((a) => [a._id.toString(), a.name] as const)
    );
    const lastByDebt = new Map(
      lastPayments.map((p) => [p._id.toString(), p.lastPaidAt] as const)
    );

    const closedItems = closedDebts.map((d) => {
      const id = d._id.toString();
      const lastPaidAt = lastByDebt.get(id) ?? null;
      const fallback =
        (d as { updatedAt?: Date }).updatedAt ??
        (d as { createdAt?: Date }).createdAt ??
        null;
      const sortAt = lastPaidAt ?? fallback;
      return {
        _id: id,
        name: d.name,
        kind: d.kind,
        originalAmount: d.originalAmount as number,
        remainingAmount: d.remainingAmount as number,
        currency: d.currency as Currency,
        status: d.status as string,
        dueDate: d.dueDate ? new Date(d.dueDate).toISOString() : undefined,
        lastPaidAt: lastPaidAt ? new Date(lastPaidAt).toISOString() : null,
        sortAt: sortAt ? new Date(sortAt).toISOString() : "",
      };
    });

    closedItems.sort((a, b) => {
      const ta = a.sortAt ? new Date(a.sortAt).getTime() : 0;
      const tb = b.sortAt ? new Date(b.sortAt).getTime() : 0;
      return tb - ta;
    });

    const paymentItems = payments.map((p) => {
      const debtId = p.debtId.toString();
      const debt = debtById.get(debtId);
      const accountId = p.accountId?.toString() ?? "";
      const title =
        (p.notes && String(p.notes).trim()) || debt?.name || "Payment";
      return {
        _id: p._id.toString(),
        title,
        notes: p.notes ?? undefined,
        debtId,
        debtName: debt?.name ?? "—",
        debtKind: debt?.kind,
        debtStatus: debt?.status ?? "ACTIVE",
        debtRemaining: (debt?.remainingAmount as number | undefined) ?? 0,
        debtOriginal: (debt?.originalAmount as number | undefined) ?? 0,
        debtMonthly:
          (debt?.plannedPayment as number | undefined) ??
          (debt?.minimumPayment as number | undefined) ??
          null,
        accountId,
        accountName: accountById.get(accountId) ?? "—",
        amount: p.amount as number,
        currency: p.currency as Currency,
        date: new Date(p.date).toISOString(),
        sortAt: new Date(p.date).toISOString(),
        transactionId: p.transactionId
          ? p.transactionId.toString()
          : null,
      };
    });

    const primaryCurrency: Currency =
      (paymentItems.find((p) => p.currency === "IDR")?.currency as Currency) ??
      paymentItems[0]?.currency ??
      "IDR";

    const totalPaid = paymentItems
      .filter((p) => p.currency === primaryCurrency)
      .reduce((s, p) => s + p.amount, 0);

    const monthlySeries = buildPaymentMonthlySeries(
      paymentItems.map((p) => ({
        date: p.date,
        amount: p.amount,
        currency: p.currency,
      })),
      primaryCurrency,
      6,
      new Date(),
      "id-ID"
    );

    return ok({
      payments: paymentItems,
      closedDebts: closedItems,
      summary: {
        totalPaid,
        currency: primaryCurrency,
        paymentCount: paymentItems.length,
        closedCount: closedItems.length,
      },
      monthlySeries,
    });
  } catch (error) {
    return handleError(error);
  }
}
