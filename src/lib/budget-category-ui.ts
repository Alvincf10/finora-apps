import type { LucideIcon } from "lucide-react";
import {
  Building2,
  Car,
  Coffee,
  Gamepad2,
  Heart,
  Home,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  UtensilsCrossed,
  Wifi,
} from "lucide-react";

export type BudgetCategoryVisual = {
  icon: LucideIcon;
  bg: string;
  fg: string;
  bar: string;
};

const RULES: Array<{ match: RegExp; visual: BudgetCategoryVisual }> = [
  {
    match: /food|makan|resto|restaurant|cafe|kopi/i,
    visual: {
      icon: UtensilsCrossed,
      bg: "bg-amber-500/20",
      fg: "text-amber-400",
      bar: "bg-amber-400",
    },
  },
  {
    match: /grocer|belanja|supermarket|pasar|sembako/i,
    visual: {
      icon: ShoppingCart,
      bg: "bg-sky-500/20",
      fg: "text-sky-400",
      bar: "bg-sky-400",
    },
  },
  {
    match: /entertain|hiburan|game|movie|film|streaming|netflix|spotify/i,
    visual: {
      icon: Gamepad2,
      bg: "bg-violet-500/20",
      fg: "text-violet-400",
      bar: "bg-violet-400",
    },
  },
  {
    match: /relation|pacar|dating|kencan|gift|hadiah/i,
    visual: {
      icon: Heart,
      bg: "bg-rose-500/20",
      fg: "text-rose-400",
      bar: "bg-rose-400",
    },
  },
  {
    match: /transport|bensin|grab|gojek|tol|parkir|ojek/i,
    visual: {
      icon: Car,
      bg: "bg-emerald-500/20",
      fg: "text-emerald-400",
      bar: "bg-emerald-400",
    },
  },
  {
    match: /housing|sewa|kos|rent|rumah/i,
    visual: {
      icon: Home,
      bg: "bg-orange-500/20",
      fg: "text-orange-400",
      bar: "bg-orange-400",
    },
  },
  {
    match: /internet|wifi|pulsa|kuota|telco/i,
    visual: {
      icon: Wifi,
      bg: "bg-cyan-500/20",
      fg: "text-cyan-400",
      bar: "bg-cyan-400",
    },
  },
  {
    match: /shopping|fashion|clothes|baju/i,
    visual: {
      icon: ShoppingBag,
      bg: "bg-fuchsia-500/20",
      fg: "text-fuchsia-400",
      bar: "bg-fuchsia-400",
    },
  },
  {
    match: /coffee|coffee|starbucks/i,
    visual: {
      icon: Coffee,
      bg: "bg-yellow-500/20",
      fg: "text-yellow-400",
      bar: "bg-yellow-400",
    },
  },
  {
    match: /subscri|langganan|saas/i,
    visual: {
      icon: Sparkles,
      bg: "bg-primary/20",
      fg: "text-primary",
      bar: "bg-primary",
    },
  },
];

const FALLBACK: BudgetCategoryVisual = {
  icon: Building2,
  bg: "bg-primary/15",
  fg: "text-primary",
  bar: "bg-primary",
};

export function resolveBudgetCategoryVisual(
  name: string
): BudgetCategoryVisual {
  return RULES.find((r) => r.match.test(name))?.visual ?? FALLBACK;
}

export type BudgetStatusKind =
  | "healthy"
  | "warning"
  | "exhausted"
  | "overflow";

export function budgetStatusKind(opts: {
  utilizationPercentage: number;
  overBudget: boolean;
}): BudgetStatusKind {
  if (opts.overBudget || opts.utilizationPercentage > 100) return "overflow";
  if (opts.utilizationPercentage >= 100) return "exhausted";
  if (opts.utilizationPercentage >= 80) return "warning";
  return "healthy";
}
