import { Account } from "@/models/Account";
import { Debt } from "@/models/Debt";
import { resolveCreditCardStatementDue } from "@/lib/financial/credit-cards";

/**
 * Keep CREDIT_STATEMENT debt mirrors aligned with their CC account.
 * Card outstanding is source of truth for remaining / planned payment.
 */
export async function syncLinkedCreditStatementDebts(
  userId: string
): Promise<number> {
  const debts = await Debt.find({
    userId,
    obligationType: "CREDIT_STATEMENT",
    linkedAccountId: { $ne: null },
    status: { $in: ["ACTIVE", "PAID"] },
  });

  if (debts.length === 0) return 0;

  const cardIds = [
    ...new Set(
      debts
        .map((d) => d.linkedAccountId?.toString())
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const cards = await Account.find({
    _id: { $in: cardIds },
    userId,
    type: "CREDIT_CARD",
  });
  const cardById = new Map(cards.map((c) => [c._id.toString(), c] as const));

  let updated = 0;
  for (const debt of debts) {
    const cardId = debt.linkedAccountId?.toString();
    if (!cardId) continue;
    const card = cardById.get(cardId);
    if (!card) continue;

    const outstanding = Math.max(0, card.currentBalance ?? 0);
    const statementDue = resolveCreditCardStatementDue(card);
    let dirty = false;

    if (debt.remainingAmount !== outstanding) {
      debt.remainingAmount = outstanding;
      dirty = true;
    }
    if ((debt.plannedPayment ?? null) !== statementDue) {
      debt.plannedPayment = statementDue > 0 ? statementDue : null;
      dirty = true;
    }
    if (outstanding > (debt.originalAmount ?? 0)) {
      debt.originalAmount = outstanding;
      dirty = true;
    }

    const nextStatus = outstanding <= 0 ? "PAID" : "ACTIVE";
    if (debt.status !== nextStatus) {
      debt.status = nextStatus;
      dirty = true;
    }

    if (dirty) {
      await debt.save();
      updated += 1;
    }
  }

  return updated;
}
