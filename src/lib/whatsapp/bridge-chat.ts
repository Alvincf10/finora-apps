import { loadIncomeSaveSuggestion } from "@/lib/financial/income-save-suggest";
import { createTransaction } from "@/lib/financial/transactions";
import {
  formatWeeklyReportWaText,
  getWeeklyReview,
  parseWeeklyReportQuery,
} from "@/lib/financial/weekly-review";
import { formatMoney } from "@/lib/money";
import { WhatsAppSession } from "@/models/WhatsAppSession";
import { buildConfirmReply } from "@/lib/whatsapp/confirm-reply";
import { getViraHelpText } from "@/lib/whatsapp/help-text";
import {
  looksLikeCalendarIntent,
  parseMoneyMessage,
} from "@/lib/whatsapp/parse-expense";
import {
  buildBalanceReply,
  parseBalanceQuery,
} from "@/lib/whatsapp/query-balance";
import {
  buildTotalsReply,
  parseTotalsQuery,
} from "@/lib/whatsapp/query-totals";
import { resolveWaAccount } from "@/lib/whatsapp/resolve-account";
import { resolveCategoryId } from "@/lib/whatsapp/resolve-category";

export type BridgeChatResult =
  | { handled: true; reply: string; kind: string }
  | { handled: false; reply: null; kind: "none" | "error"; error?: string };

/**
 * Process a natural-language Finora WA command without Baileys.
 * Used by ORION gateway via POST /api/internal/wa/chat.
 */
export async function handleFinoraBridgeChat(
  userId: string,
  text: string
): Promise<BridgeChatResult> {
  const body = text.trim();
  if (!body) return { handled: false, reply: null, kind: "none" };

  // Let ORION/VIRA own calendar & schedule intents (numbers in rooms/dates ≠ money).
  if (looksLikeCalendarIntent(body)) {
    return { handled: false, reply: null, kind: "none" };
  }

  const lower = body.toLowerCase();
  if (
    lower === "help" ||
    lower === "bantuan" ||
    lower === "vira" ||
    lower === "?" ||
    lower === "menu"
  ) {
    return { handled: true, reply: getViraHelpText(), kind: "help" };
  }

  if (parseBalanceQuery(body)) {
    return {
      handled: true,
      reply: await buildBalanceReply(userId),
      kind: "balance",
    };
  }

  if (parseWeeklyReportQuery(body)) {
    const review = await getWeeklyReview(userId, 0);
    return {
      handled: true,
      reply: formatWeeklyReportWaText(review),
      kind: "weekly",
    };
  }

  const totalsQuery = parseTotalsQuery(body);
  if (totalsQuery) {
    return {
      handled: true,
      reply: await buildTotalsReply(userId, totalsQuery),
      kind: "totals",
    };
  }

  const parsed = parseMoneyMessage(body);
  if (!parsed) {
    return { handled: false, reply: null, kind: "none" };
  }

  const session = await WhatsAppSession.findOne({ userId });
  const resolved = await resolveWaAccount(
    userId,
    session?.defaultAccountId ? String(session.defaultAccountId) : null,
    parsed.accountHint ?? null
  );
  if (!resolved.ok) {
    return { handled: true, reply: resolved.error, kind: "account_error" };
  }
  const account = resolved.account;

  if (account.currency !== parsed.currency) {
    return {
      handled: true,
      reply: `Vira · parser IDR, rekening kamu ${account.currency}.`,
      kind: "currency_mismatch",
    };
  }

  const categoryId = await resolveCategoryId(
    userId,
    parsed.type,
    parsed.categoryHint
  );
  if (!categoryId) {
    return {
      handled: true,
      reply: "Vira · kategori tidak ditemukan. Seed kategori dulu lewat app.",
      kind: "category_missing",
    };
  }

  const payTag = parsed.accountHint
    ? parsed.accountHint === "cc"
      ? "cc"
      : "debit"
    : null;

  await createTransaction(userId, {
    type: parsed.type,
    amount: parsed.amount,
    currency: parsed.currency,
    accountId: String(account._id),
    categoryId,
    description: parsed.description,
    merchant: parsed.merchant,
    date: new Date().toISOString(),
    notes: payTag
      ? `via WhatsApp Orion gateway (${payTag})`
      : "via WhatsApp Orion gateway",
    tags: payTag
      ? ["whatsapp", "orion-gateway", payTag]
      : ["whatsapp", "orion-gateway"],
  });

  let tipLine: string | undefined;
  if (parsed.type === "INCOME") {
    const tip = await loadIncomeSaveSuggestion(userId, {
      type: "INCOME",
      amount: parsed.amount,
      currency: parsed.currency,
      categoryName: parsed.categoryHint,
    });
    if (tip) {
      const pct = Math.round(tip.rate * 100);
      tipLine =
        `Vira · saran tabung ${formatMoney(tip.suggestAmount, tip.currency)}` +
        ` ke ${tip.goalName} (${pct}%, tanpa auto-debit)`;
    }
  }

  const reply = await buildConfirmReply({
    type: parsed.type,
    categoryHint: parsed.categoryHint,
    amount: parsed.amount,
    currency: parsed.currency,
    accountName: account.name,
    description: parsed.description,
    tipLine,
  });

  if (session) {
    session.lastMessageAt = new Date();
    await session.save().catch(() => undefined);
  }

  return { handled: true, reply, kind: "money" };
}
