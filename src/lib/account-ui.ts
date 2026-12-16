import type { LucideIcon } from "lucide-react";
import {
  Building2,
  CreditCard,
  Smartphone,
  Wallet,
  CircleDot,
} from "lucide-react";
import type { Currency } from "@/types";

export type AccountLike = {
  _id: string;
  name: string;
  type: string;
  currency: Currency;
  currentBalance: number;
  isActive: boolean;
  creditLimit?: number;
  debitMode?: boolean;
  createdAt?: string;
};

export type AccountVisual = {
  icon: LucideIcon;
  bg: string;
  fg: string;
  logo?: string;
};

const BANK_LOGOS: Array<{ match: RegExp; logo: string }> = [
  { match: /\bbca\b|xpresi|paspor/i, logo: "/brands/bca.png" },
  { match: /\bbni\b/i, logo: "/brands/bni.png" },
  { match: /\bbri\b/i, logo: "/brands/bri.png" },
  { match: /mandiri/i, logo: "/brands/mandiri.png" },
  { match: /mastercard|tiket\.?com/i, logo: "/brands/mastercard.png" },
  { match: /\bvisa\b/i, logo: "/brands/visa.png" },
];

export function resolveAccountVisual(
  name: string,
  type: string
): AccountVisual {
  const logo = BANK_LOGOS.find((r) => r.match.test(name))?.logo;
  if (type === "CASH") {
    return {
      icon: Wallet,
      bg: "bg-primary/15",
      fg: "text-primary",
      logo,
    };
  }
  if (type === "BANK") {
    return {
      icon: Building2,
      bg: "bg-sky-500/15",
      fg: "text-sky-400",
      logo,
    };
  }
  if (type === "E_WALLET") {
    return {
      icon: Smartphone,
      bg: "bg-violet-500/15",
      fg: "text-violet-400",
      logo,
    };
  }
  if (type === "CREDIT_CARD") {
    return {
      icon: CreditCard,
      bg: "bg-destructive/15",
      fg: "text-destructive",
      logo: logo ?? "/brands/mastercard.png",
    };
  }
  return {
    icon: CircleDot,
    bg: "bg-muted",
    fg: "text-muted-foreground",
    logo,
  };
}

export function isCreditCardType(type: string) {
  return type === "CREDIT_CARD";
}

export function isAssetType(type: string) {
  return type === "CASH" || type === "BANK" || type === "E_WALLET" || type === "OTHER";
}

/** Aggregate KPI from ledger balances already returned by the API (no FX mix). */
export function summarizeAccounts(accounts: AccountLike[], currency: Currency) {
  const scoped = accounts.filter(
    (a) => a.isActive && a.currency === currency
  );
  let assets = 0;
  let cashBank = 0;
  let liabilities = 0;
  for (const a of scoped) {
    if (isCreditCardType(a.type)) {
      liabilities += a.currentBalance;
    } else if (isAssetType(a.type)) {
      assets += a.currentBalance;
      if (a.type === "CASH" || a.type === "BANK") {
        cashBank += a.currentBalance;
      }
    }
  }
  return {
    currency,
    assets,
    cashBank,
    liabilities,
    netWorth: assets - liabilities,
  };
}

export function countByType(accounts: AccountLike[]) {
  const counts: Record<string, number> = {
    ALL: 0,
    CASH: 0,
    BANK: 0,
    E_WALLET: 0,
    CREDIT_CARD: 0,
    OTHER: 0,
  };
  for (const a of accounts) {
    if (!a.isActive) continue;
    counts.ALL += 1;
    if (counts[a.type] != null) counts[a.type] += 1;
  }
  return counts;
}

export type AccountSort =
  | "name-asc"
  | "name-desc"
  | "balance-desc"
  | "balance-asc"
  | "created-desc";

export function sortAccounts(
  accounts: AccountLike[],
  sort: AccountSort
): AccountLike[] {
  const list = [...accounts];
  list.sort((a, b) => {
    if (sort === "name-asc") return a.name.localeCompare(b.name);
    if (sort === "name-desc") return b.name.localeCompare(a.name);
    if (sort === "balance-desc") return b.currentBalance - a.currentBalance;
    if (sort === "balance-asc") return a.currentBalance - b.currentBalance;
    const ac = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bc = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return bc - ac;
  });
  return list;
}
