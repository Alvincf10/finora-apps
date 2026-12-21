import type { LucideIcon } from "lucide-react";
import {
  Flag,
  GraduationCap,
  HeartHandshake,
  PiggyBank,
  Plane,
  Shield,
  Sparkles,
  Target,
  Wallet,
} from "lucide-react";

export type GoalVisual = {
  icon: LucideIcon;
  bg: string;
  fg: string;
};

const RULES: Array<{ match: RegExp; visual: GoalVisual }> = [
  {
    match: /basic|darurat|emergency|tabungan\s*dasar/i,
    visual: {
      icon: PiggyBank,
      bg: "bg-primary/20",
      fg: "text-primary",
    },
  },
  {
    match: /tiket|pesawat|travel|liburan|jepang|japan|trip/i,
    visual: {
      icon: Plane,
      bg: "bg-sky-500/20",
      fg: "text-sky-400",
    },
  },
  {
    match: /educat|sekolah|kuliah|school/i,
    visual: {
      icon: GraduationCap,
      bg: "bg-violet-500/20",
      fg: "text-violet-400",
    },
  },
  {
    match: /charity|donasi|zakat|sedekah/i,
    visual: {
      icon: HeartHandshake,
      bg: "bg-rose-500/20",
      fg: "text-rose-400",
    },
  },
  {
    match: /wealth|invest|saham|aset/i,
    visual: {
      icon: Sparkles,
      bg: "bg-amber-500/20",
      fg: "text-amber-400",
    },
  },
  {
    match: /wallet|dompet|cash/i,
    visual: {
      icon: Wallet,
      bg: "bg-emerald-500/20",
      fg: "text-emerald-400",
    },
  },
  {
    match: /protect|asuransi|insurance/i,
    visual: {
      icon: Shield,
      bg: "bg-cyan-500/20",
      fg: "text-cyan-400",
    },
  },
];

const BY_TYPE: Record<string, GoalVisual> = {
  BASIC_SAVINGS: {
    icon: PiggyBank,
    bg: "bg-primary/20",
    fg: "text-primary",
  },
  EMERGENCY_FUND: {
    icon: Shield,
    bg: "bg-sky-500/20",
    fg: "text-sky-400",
  },
  EDUCATION: {
    icon: GraduationCap,
    bg: "bg-violet-500/20",
    fg: "text-violet-400",
  },
  CHARITY: {
    icon: HeartHandshake,
    bg: "bg-rose-500/20",
    fg: "text-rose-400",
  },
  WEALTH: {
    icon: Sparkles,
    bg: "bg-amber-500/20",
    fg: "text-amber-400",
  },
};

const FALLBACK: GoalVisual = {
  icon: Target,
  bg: "bg-secondary/20",
  fg: "text-secondary",
};

export function resolveGoalVisual(
  name: string,
  goalType?: string
): GoalVisual {
  if (goalType && BY_TYPE[goalType]) return BY_TYPE[goalType];
  return RULES.find((r) => r.match.test(name))?.visual ?? FALLBACK;
}

export type GoalFilter = "all" | "active" | "completed";
export type GoalSort =
  | "nearest"
  | "progressHigh"
  | "progressLow"
  | "targetHigh";

export function goalFilterMatch(status: string, filter: GoalFilter) {
  if (filter === "all") return true;
  if (filter === "active") return status === "ACTIVE";
  return status === "COMPLETED" || status === "CANCELLED";
}

export function sortGoals<
  T extends {
    name: string;
    targetAmount: number;
    currentAmount: number;
    targetDate?: string;
    status: string;
  },
>(items: T[], sort: GoalSort): T[] {
  const copy = [...items];
  copy.sort((a, b) => {
    if (sort === "nearest") {
      const ad = a.targetDate
        ? new Date(a.targetDate).getTime()
        : Number.MAX_SAFE_INTEGER;
      const bd = b.targetDate
        ? new Date(b.targetDate).getTime()
        : Number.MAX_SAFE_INTEGER;
      return ad - bd || a.name.localeCompare(b.name);
    }
    const ap =
      a.targetAmount > 0 ? a.currentAmount / a.targetAmount : 0;
    const bp =
      b.targetAmount > 0 ? b.currentAmount / b.targetAmount : 0;
    if (sort === "progressHigh") return bp - ap;
    if (sort === "progressLow") return ap - bp;
    return b.targetAmount - a.targetAmount;
  });
  return copy;
}

/** Months to finish all active goals if each saves at its ideal monthly pace. */
export function projectOverallMonths(
  goals: Array<{
    status: string;
    targetAmount: number;
    currentAmount: number;
    idealMonthly: number | null;
  }>
): number | null {
  let remaining = 0;
  let monthly = 0;
  for (const g of goals) {
    if (g.status !== "ACTIVE") continue;
    const gap = Math.max(0, g.targetAmount - g.currentAmount);
    if (gap <= 0) continue;
    remaining += gap;
    if (g.idealMonthly && g.idealMonthly > 0) monthly += g.idealMonthly;
  }
  if (remaining <= 0) return 0;
  if (monthly <= 0) return null;
  return Math.ceil(remaining / monthly);
}

/** Keep ACTIVE/COMPLETED in sync after a target or saved-amount edit. */
export function goalStatusAfterAmounts(
  status: string,
  currentAmount: number,
  targetAmount: number
) {
  if (status === "CANCELLED") return status;
  if (currentAmount >= targetAmount) return "COMPLETED";
  if (status === "COMPLETED" && currentAmount < targetAmount) return "ACTIVE";
  return status;
}

export const GOAL_FLAG_ICON = Flag;
