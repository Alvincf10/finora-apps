import { formatMoney } from "@/lib/money";
import type { Currency } from "@/types";

export type WaConfirmInput = {
  type: "INCOME" | "EXPENSE";
  categoryHint: string;
  amount: number;
  currency: Currency;
  accountName: string;
  description: string;
  /** Optional tip line already formatted (income save suggestion). */
  tipLine?: string;
};

const CATEGORY_ID: Record<string, string> = {
  Food: "makanan",
  Groceries: "belanja dapur",
  Relationship: "bareng pasangan",
  Housing: "rumah / kos",
  Lifestyle: "gaya hidup",
  Flazz: "Flazz",
  Transport: "transport",
  Fuel: "bensin",
  Bills: "tagihan",
  Debt: "cicilan / hutang",
  Savings: "tabungan",
  Other: "lainnya",
  "Other Income": "pemasukan lain",
  Salary: "gaji",
  Freelance: "freelance",
};

/** Stable prefix so echo-guard never re-handles bot replies. */
export const WA_CONFIRM_PREFIX = "Vira ·";

export function categoryLabelId(categoryHint: string): string {
  return CATEGORY_ID[categoryHint] ?? categoryHint.toLowerCase();
}

/**
 * Deterministic warm Indonesian confirm — always available (no LLM).
 * Example: "Vira · Oke, sudah ku catat makan Rp15.000 di kategori makanan (BCA)."
 */
export function buildNaturalConfirmReply(input: WaConfirmInput): string {
  const amount = formatMoney(input.amount, input.currency);
  const cat = categoryLabelId(input.categoryHint);
  const desc = input.description.trim().toLowerCase();
  const account = input.accountName.trim();

  let core: string;
  if (input.type === "EXPENSE") {
    const variants = [
      `Oke, sudah ku catat ${desc} ${amount} di kategori ${cat} (${account}).`,
      `Sip, ${desc} ${amount} masuk ke ${cat} lewat ${account}.`,
      `Noted — pengeluaran ${amount} untuk ${desc}, kategori ${cat} (${account}).`,
    ];
    core = variants[Math.abs(hashText(desc + amount)) % variants.length]!;
  } else {
    const variants = [
      `Oke, pemasukan ${desc} ${amount} sudah masuk (${cat}, ${account}).`,
      `Sip, ${amount} dari ${desc} tercatat di ${account}.`,
    ];
    core = variants[Math.abs(hashText(desc + amount)) % variants.length]!;
  }

  const lines = [`${WA_CONFIRM_PREFIX} ${core}`];
  if (input.tipLine?.trim()) {
    lines.push(input.tipLine.trim());
  }
  return lines.join("\n");
}

/**
 * Optional DeepSeek (Command Code) / OpenRouter polish.
 * Falls back to {@link buildNaturalConfirmReply} on any failure or missing key.
 */
export async function buildConfirmReply(input: WaConfirmInput): Promise<string> {
  const fallback = buildNaturalConfirmReply(input);
  const polished = await polishConfirmWithLlm(input, fallback);
  return polished ?? fallback;
}

async function polishConfirmWithLlm(
  input: WaConfirmInput,
  fallback: string
): Promise<string | null> {
  const commandCodeKey = (process.env.COMMANDCODE_API_KEY ?? "").trim();
  const openRouterKey = (process.env.OPENROUTER_API_KEY ?? "").trim();

  let baseUrl: string;
  let apiKey: string;
  let model: string;

  if (commandCodeKey) {
    baseUrl = (
      process.env.COMMANDCODE_BASE_URL ??
      "https://api.commandcode.ai/provider/v1"
    ).replace(/\/$/, "");
    apiKey = commandCodeKey;
    model =
      (process.env.COMMANDCODE_MODEL ?? "deepseek/deepseek-v4-flash").trim();
  } else if (openRouterKey) {
    baseUrl = "https://openrouter.ai/api/v1";
    apiKey = openRouterKey;
    model = (process.env.OPENROUTER_MODEL_SIMPLE_SUMMARY ??
      process.env.OPENROUTER_MODEL ??
      "deepseek/deepseek-chat")
      .trim();
  } else {
    return null;
  }

  const amount = formatMoney(input.amount, input.currency);
  const cat = categoryLabelId(input.categoryHint);
  const kind = input.type === "EXPENSE" ? "pengeluaran" : "pemasukan";

  const system = [
    "Kamu asisten keuangan pribadi Finora di WhatsApp.",
    "Balas 1 kalimat singkat bahasa Indonesia santai/akrab (boleh 'oke', 'sip', 'noted').",
    "Wajib konfirmasi: sudah tercatat, nominal, deskripsi singkat, kategori, rekening.",
    "Jangan tanya balik. Jangan emoji berlebihan (max 1). Jangan markdown.",
    `Awali tepat dengan "${WA_CONFIRM_PREFIX} " (spasi setelah titik tengah).`,
    "Jangan menambah fakta di luar data yang diberi.",
  ].join(" ");

  const user = [
    `Jenis: ${kind}`,
    `Deskripsi: ${input.description}`,
    `Nominal: ${amount}`,
    `Kategori: ${cat} (${input.categoryHint})`,
    `Rekening: ${input.accountName}`,
    input.tipLine ? `Tips opsional (boleh diabaikan): ${input.tipLine}` : "",
    `Contoh gaya: ${fallback}`,
  ]
    .filter(Boolean)
    .join("\n");

  const timeoutMs = Number(process.env.WA_CONFIRM_LLM_TIMEOUT_MS ?? 3500);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.6,
        max_tokens: 120,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const raw = json.choices?.[0]?.message?.content?.trim() ?? "";
    return sanitizeLlmConfirm(raw, fallback);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeLlmConfirm(raw: string, fallback: string): string | null {
  if (!raw) return null;
  let text = raw
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\*\*/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)[0];

  if (!text || text.length > 280) return null;

  if (!text.startsWith(WA_CONFIRM_PREFIX)) {
    text = `${WA_CONFIRM_PREFIX} ${text.replace(/^vira\s*[·.•\-–:]?\s*/i, "")}`;
  }

  // Must still look like a confirm (not a question / refusal)
  if (/[?？]\s*$/.test(text) || /tidak bisa|maaf,?\s*saya/i.test(text)) {
    return null;
  }

  return text || fallback;
}

function hashText(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) {
    h = (h * 31 + value.charCodeAt(i)) | 0;
  }
  return h;
}
