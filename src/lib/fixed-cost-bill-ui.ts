import type { LucideIcon } from "lucide-react";
import {
  Building2,
  Car,
  CreditCard,
  Droplets,
  Film,
  Flame,
  Gamepad2,
  Home,
  Music2,
  Phone,
  Shield,
  Sparkles,
  Tv,
  Wifi,
  Zap,
} from "lucide-react";

export type BillTone = {
  bg: string;
  iconBg: string;
};

const PALETTE: BillTone[] = [
  { bg: "#1F7A4D", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#C62828", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#2E7D32", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#1565C0", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#283593", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#AD1457", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#0277BD", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#00695C", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#455A64", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#EF6C00", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#6A1B9A", iconBg: "rgba(255,255,255,0.18)" },
  { bg: "#00838F", iconBg: "rgba(255,255,255,0.18)" },
];

type BrandRule = {
  match: RegExp;
  icon: LucideIcon;
  category: string;
  /** Path under /public */
  logo?: string;
  tone?: BillTone;
};

const BRAND_RULES: BrandRule[] = [
  {
    match: /netflix/i,
    icon: Film,
    category: "Subscriptions",
    logo: "/brands/netflix.svg",
    tone: { bg: "#B71C1C", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /spotify/i,
    icon: Music2,
    category: "Subscriptions",
    logo: "/brands/spotify.svg",
    tone: { bg: "#1B5E20", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /youtube|yt\s*premium/i,
    icon: Tv,
    category: "Subscriptions",
    logo: "/brands/youtube.svg",
    tone: { bg: "#B71C1C", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /disney/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/disneyplus.png",
    tone: { bg: "#0D47A1", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /chatgpt|openai/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/chatgpt.png",
    tone: { bg: "#104D3A", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /claude/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/claude.png",
    tone: { bg: "#5D4037", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /gemini/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/gemini.png",
    tone: { bg: "#1565C0", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /google\s*cloud|gcp|googlecloud/i,
    icon: Building2,
    category: "Subscriptions",
    logo: "/brands/googlecloud.svg",
    tone: { bg: "#1565C0", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /google\s*one|google\s*drive|google\s*workspace|google/i,
    icon: Building2,
    category: "Subscriptions",
    logo: "/brands/google.svg",
    tone: { bg: "#1A73E8", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /apple|icloud|icloud\+|apple\s*one/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/apple.svg",
    tone: { bg: "#212121", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /microsoft|office|365|xbox\s*game\s*pass/i,
    icon: Building2,
    category: "Subscriptions",
    logo: "/brands/microsoft.svg",
    tone: { bg: "#0D47A1", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /amazon\s*prime|prime\s*video/i,
    icon: Tv,
    category: "Subscriptions",
    logo: "/brands/amazonprime.svg",
    tone: { bg: "#0D47A1", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /aws|amazon\s*web/i,
    icon: Building2,
    category: "Subscriptions",
    logo: "/brands/amazonaws.svg",
    tone: { bg: "#EF6C00", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /notion/i,
    icon: Building2,
    category: "Subscriptions",
    logo: "/brands/notion.svg",
    tone: { bg: "#212121", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /github|copilot/i,
    icon: Building2,
    category: "Subscriptions",
    logo: "/brands/github.svg",
    tone: { bg: "#212121", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /figma/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/figma.svg",
    tone: { bg: "#AD1457", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /canva/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/canva.svg",
    tone: { bg: "#0277BD", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /adobe|photoshop|creative\s*cloud/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/adobe.svg",
    tone: { bg: "#C62828", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /duolingo/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/duolingo.svg",
    tone: { bg: "#2E7D32", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /grammarly/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/grammarly.svg",
    tone: { bg: "#00695C", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /discord/i,
    icon: Sparkles,
    category: "Subscriptions",
    logo: "/brands/discord.svg",
    tone: { bg: "#3949AB", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /twitch/i,
    icon: Tv,
    category: "Subscriptions",
    logo: "/brands/twitch.svg",
    tone: { bg: "#6A1B9A", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /shopee/i,
    icon: Building2,
    category: "Subscriptions",
    logo: "/brands/shopee.svg",
    tone: { bg: "#E65100", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /telkomsel|halo/i,
    icon: Phone,
    category: "Internet",
    logo: "/brands/telkomsel.png",
    tone: { bg: "#C62828", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /\bxl\b|axis/i,
    icon: Phone,
    category: "Internet",
    logo: "/brands/xl.png",
    tone: { bg: "#1A237E", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /indosat|im3|tri\b|3\s*indonesia|smartfren/i,
    icon: Phone,
    category: "Internet",
    tone: { bg: "#F9A825", iconBg: "rgba(0,0,0,0.12)" },
  },
  {
    // Generic prepaid data / pulsa without a named carrier → Telkomsel (most common)
    match: /kuota|pulsa|paket\s*data|data\s*plan/i,
    icon: Phone,
    category: "Internet",
    logo: "/brands/telkomsel.png",
    tone: { bg: "#C62828", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /pln|listrik/i,
    icon: Zap,
    category: "Household",
    tone: { bg: "#F9A825", iconBg: "rgba(0,0,0,0.12)" },
  },
  {
    match: /pgn|gas/i,
    icon: Flame,
    category: "Household",
    logo: "/brands/pgn.png",
    tone: { bg: "#EF6C00", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /pdam|air\b/i,
    icon: Droplets,
    category: "Household",
    tone: { bg: "#0277BD", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /wifi|indihome|biznet|firstmedia|internet/i,
    icon: Wifi,
    category: "Internet",
    tone: { bg: "#1565C0", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /bpjs|asuransi|insurance/i,
    icon: Shield,
    category: "Insurance",
    logo: "/brands/bpjs.png",
    tone: { bg: "#00695C", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /sewa|kontrakan|kos|rent|housing/i,
    icon: Home,
    category: "Housing",
    tone: { bg: "#5D4037", iconBg: "rgba(255,255,255,0.2)" },
  },
  {
    match: /\bbca\b/i,
    icon: CreditCard,
    category: "Credit Card",
    logo: "/brands/bca.png",
    tone: { bg: "#0D47A1", iconBg: "rgba(255,255,255,0.18)" },
  },
  {
    match: /mandiri/i,
    icon: CreditCard,
    category: "Credit Card",
    logo: "/brands/mandiri.png",
    tone: { bg: "#003D2C", iconBg: "rgba(255,255,255,0.18)" },
  },
  {
    match: /\bbri\b/i,
    icon: CreditCard,
    category: "Credit Card",
    logo: "/brands/bri.png",
    tone: { bg: "#1B5E20", iconBg: "rgba(255,255,255,0.18)" },
  },
  {
    match: /\bbni\b/i,
    icon: CreditCard,
    category: "Credit Card",
    logo: "/brands/bni.png",
    tone: { bg: "#F9A825", iconBg: "rgba(0,0,0,0.12)" },
  },
  {
    match: /cc\b|kartu\s*kredit|visa/i,
    icon: CreditCard,
    category: "Credit Card",
    logo: "/brands/visa.svg",
    tone: { bg: "#212121", iconBg: "rgba(255,255,255,0.18)" },
  },
  {
    match: /mastercard/i,
    icon: CreditCard,
    category: "Credit Card",
    logo: "/brands/mastercard.svg",
    tone: { bg: "#212121", iconBg: "rgba(255,255,255,0.18)" },
  },
  {
    match: /mobil|motor|parkir|toll|flazz/i,
    icon: Car,
    category: "Transport",
  },
  {
    match: /steam/i,
    icon: Gamepad2,
    category: "Subscriptions",
    logo: "/brands/steam.svg",
  },
  {
    match: /playstation|ps\s*(plus|n)/i,
    icon: Gamepad2,
    category: "Subscriptions",
    logo: "/brands/playstation.svg",
  },
  {
    match: /xbox/i,
    icon: Gamepad2,
    category: "Subscriptions",
    logo: "/brands/xbox.svg",
  },
  {
    match: /game/i,
    icon: Gamepad2,
    category: "Subscriptions",
  },
];

export type BillVisual = {
  icon: LucideIcon;
  category: string;
  tone: BillTone;
  logo?: string;
};

export function resolveBillVisual(
  name: string,
  index: number,
  notes?: string
): BillVisual {
  const haystack = `${name} ${notes ?? ""}`.trim();
  const rule = BRAND_RULES.find((r) => r.match.test(haystack));
  if (rule) {
    return {
      icon: rule.icon,
      category: rule.category,
      tone: rule.tone ?? PALETTE[index % PALETTE.length],
      logo: rule.logo,
    };
  }
  return {
    icon: Building2,
    category: "Fixed cost",
    tone: PALETTE[index % PALETTE.length],
  };
}

export type BillDueStatus =
  | { kind: "paid"; label: string }
  | { kind: "overdue"; label: string }
  | { kind: "tomorrow"; label: string }
  | { kind: "days"; label: string; days: number }
  | { kind: "inactive"; label: string };

/** Approximate due date in the current calendar month from dueDay. */
export function billDueStatus(opts: {
  dueDay: number;
  paidThisCycle?: boolean;
  isActive: boolean;
  now?: Date;
}): BillDueStatus {
  if (!opts.isActive) return { kind: "inactive", label: "Off" };
  if (opts.paidThisCycle) return { kind: "paid", label: "Paid" };

  const now = opts.now ?? new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  const day = Math.min(Math.max(1, opts.dueDay), lastDay);
  const due = new Date(year, month, day);
  due.setHours(23, 59, 59, 999);

  const startToday = new Date(year, month, now.getDate());
  startToday.setHours(0, 0, 0, 0);
  const dueStart = new Date(year, month, day);
  dueStart.setHours(0, 0, 0, 0);

  const diffMs = dueStart.getTime() - startToday.getTime();
  const days = Math.round(diffMs / 86_400_000);

  if (days < 0) return { kind: "overdue", label: "Overdue" };
  if (days === 0) return { kind: "days", label: "Due today", days: 0 };
  if (days === 1) return { kind: "tomorrow", label: "Tomorrow" };
  return { kind: "days", label: `${days} days left`, days };
}

export function clampDueDay(dueDay: number, year: number, month: number) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return Math.min(Math.max(1, dueDay), lastDay);
}

export function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const startPad = first.getDay(); // 0 Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<number | null> = [];
  for (let i = 0; i < startPad; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
