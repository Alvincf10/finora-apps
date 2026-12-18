import type { LucideIcon } from "lucide-react";
import {
  CreditCard,
  Home,
  Landmark,
  ShoppingBag,
  Smartphone,
} from "lucide-react";
import type { DebtKind } from "@/types";

export type DebtVisual = {
  icon: LucideIcon;
  bg: string;
  fg: string;
  typeLabelKey:
    | "debts.kindConsumer"
    | "debts.kindMortgage"
    | "debts.kindOther"
    | "debts.typeCreditCard"
    | "debts.typeBnpl";
};

const NAME_RULES: Array<{ match: RegExp; visual: DebtVisual }> = [
  {
    match:
      /kredi\s*vo|akulaku|shopee\s*pay\s*later|spaylater|gopay\s*later|indodana|home\s*credit/i,
    visual: {
      icon: Smartphone,
      bg: "bg-orange-500/20",
      fg: "text-orange-400",
      typeLabelKey: "debts.typeBnpl",
    },
  },
  {
    match:
      /\bcc\b|kartu\s*kredit|credit\s*card|visa|mastercard|bca\s*card|mandiri/i,
    visual: {
      icon: CreditCard,
      bg: "bg-sky-500/20",
      fg: "text-sky-400",
      typeLabelKey: "debts.typeCreditCard",
    },
  },
  {
    match: /kpr|mortgage|rumah/i,
    visual: {
      icon: Home,
      bg: "bg-emerald-500/20",
      fg: "text-emerald-400",
      typeLabelKey: "debts.kindMortgage",
    },
  },
];

export function resolveDebtVisual(
  name: string,
  kind?: DebtKind
): DebtVisual {
  const byName = NAME_RULES.find((r) => r.match.test(name));
  if (byName) return byName.visual;

  if (kind === "MORTGAGE") {
    return {
      icon: Home,
      bg: "bg-emerald-500/20",
      fg: "text-emerald-400",
      typeLabelKey: "debts.kindMortgage",
    };
  }
  if (kind === "OTHER") {
    return {
      icon: Landmark,
      bg: "bg-violet-500/20",
      fg: "text-violet-400",
      typeLabelKey: "debts.kindOther",
    };
  }
  return {
    icon: ShoppingBag,
    bg: "bg-amber-500/20",
    fg: "text-amber-400",
    typeLabelKey: "debts.kindConsumer",
  };
}

export type UpcomingPayStatus =
  | "paid"
  | "overdue"
  | "dueSoon"
  | "upcoming";

export function upcomingPayStatus(opts: {
  dueDate?: string;
  remainingDue: number;
  now?: Date;
}): UpcomingPayStatus {
  if (opts.remainingDue <= 0) return "paid";
  if (!opts.dueDate) return "upcoming";

  const now = opts.now ?? new Date();
  const due = new Date(opts.dueDate);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffDays = Math.round(
    (dueDay.getTime() - startToday.getTime()) / 86_400_000
  );

  if (diffDays < 0) return "overdue";
  if (diffDays <= 7) return "dueSoon";
  return "upcoming";
}

export function debtProgressPct(original: number, remaining: number) {
  if (original <= 0) return 0;
  const paid = Math.max(0, original - remaining);
  return Math.min(100, Math.round((paid / original) * 1000) / 10);
}

export function portfolioFilterMatch(
  status: string,
  filter: "all" | "active" | "completed"
) {
  if (filter === "all") return true;
  if (filter === "active") return status === "ACTIVE";
  return status === "PAID" || status === "CANCELLED";
}

/** Unpaid dues for the Upcoming list, sorted by due date then name. */
export function sortUpcomingDebtPayments<
  T extends { remainingDue: number; dueDate?: string; name: string },
>(items: T[]): T[] {
  return items
    .filter((d) => d.remainingDue > 0)
    .sort((a, b) => {
      const ad = a.dueDate
        ? new Date(a.dueDate).getTime()
        : Number.MAX_SAFE_INTEGER;
      const bd = b.dueDate
        ? new Date(b.dueDate).getTime()
        : Number.MAX_SAFE_INTEGER;
      return ad - bd || a.name.localeCompare(b.name);
    });
}
