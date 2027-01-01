"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Scale,
  Search,
  TrendingUp,
  Wallet,
  CreditCard as CreditCardIcon,
} from "lucide-react";
import { api, peekApiCache } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CurrencyAmountInput } from "@/components/currency-amount-input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  countByType,
  isCreditCardType,
  resolveAccountVisual,
  sortAccounts,
  summarizeAccounts,
  type AccountSort,
} from "@/lib/account-ui";

type Account = {
  _id: string;
  name: string;
  type: string;
  currency: Currency;
  currentBalance: number;
  initialBalance: number;
  isActive: boolean;
  creditLimit?: number;
  statementDueAmount?: number;
  statementDueDay?: number;
  debitMode?: boolean;
  createdAt?: string;
};

type TypeFilter = "ALL" | "CASH" | "BANK" | "E_WALLET" | "CREDIT_CARD" | "OTHER";

function isCreditCard(type: string) {
  return isCreditCardType(type);
}

export default function AccountsPage() {
  const { t, intlLocale } = useI18n();
  const [accounts, setAccounts] = useState<Account[]>(
    () => peekApiCache<Account[]>("/api/accounts") ?? []
  );
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState<string | null>(null);
  const [formCurrency, setFormCurrency] = useState<Currency>("IDR");
  const [createType, setCreateType] = useState("BANK");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<AccountSort>("name-asc");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const { pending: creating, begin: beginCreate, end: endCreate } =
    useSubmitLock();
  const { pending: savingEdit, begin: beginEdit, end: endEdit } =
    useSubmitLock();
  const { pending: mutating, begin: beginMutate, end: endMutate } =
    useSubmitLock();

  const editing = accounts.find((a) => a._id === editOpen) ?? null;

  async function load() {
    setAccounts(await api<Account[]>("/api/accounts"));
  }

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);

  const reportingCurrency = useMemo(() => {
    const active = accounts.filter((a) => a.isActive);
    const idr = active.find((a) => a.currency === "IDR");
    return idr?.currency ?? active[0]?.currency ?? "IDR";
  }, [accounts]);

  const summary = useMemo(
    () => summarizeAccounts(accounts, reportingCurrency),
    [accounts, reportingCurrency]
  );

  const counts = useMemo(() => countByType(accounts), [accounts]);

  const visible = useMemo(() => {
    let list = accounts.filter((a) =>
      showArchived ? !a.isActive : a.isActive
    );
    if (typeFilter !== "ALL") {
      list = list.filter((a) => a.type === typeFilter);
    }
    const query = q.trim().toLowerCase();
    if (query) {
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(query) ||
          a.type.toLowerCase().replaceAll("_", " ").includes(query)
      );
    }
    return sortAccounts(list, sort);
  }, [accounts, typeFilter, q, sort, showArchived]);

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    const form = new FormData(e.currentTarget);
    const currency = String(form.get("currency")) as Currency;
    const type = String(form.get("type"));
    const cc = isCreditCard(type);
    if (!beginCreate()) return;
    try {
      await api("/api/accounts", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          type,
          currency,
          initialBalance: toMinorUnits(
            Number(form.get("initialBalance")),
            currency
          ),
          ...(cc
            ? {
                creditLimit: toMinorUnits(
                  Number(form.get("creditLimit") || 0),
                  currency
                ),
                statementDueAmount: toMinorUnits(
                  Number(form.get("statementDueAmount") || 0),
                  currency
                ),
                statementDueDay:
                  Number(form.get("statementDueDay") || 0) || undefined,
                debitMode: form.get("debitMode") === "on",
              }
            : {}),
        }),
      });
      toast.success(t("accounts.created"));
      setOpen(false);
      setCreateType("BANK");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endCreate();
    }
  }

  async function onEdit(e: React.FormEvent<HTMLFormElement>, account: Account) {
    e.preventDefault();
    if (savingEdit) return;
    const form = new FormData(e.currentTarget);
    const type = String(form.get("type"));
    const cc = isCreditCard(type);
    if (!beginEdit()) return;
    try {
      await api(`/api/accounts/${account._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.get("name"),
          type,
          currentBalance: toMinorUnits(
            Number(form.get("currentBalance")),
            account.currency
          ),
          ...(cc
            ? {
                creditLimit: toMinorUnits(
                  Number(form.get("creditLimit") || 0),
                  account.currency
                ),
                statementDueAmount: toMinorUnits(
                  Number(form.get("statementDueAmount") || 0),
                  account.currency
                ),
                statementDueDay:
                  Number(form.get("statementDueDay") || 0) || null,
                debitMode: form.get("debitMode") === "on",
              }
            : {
                creditLimit: null,
                statementDueAmount: null,
                statementDueDay: null,
                debitMode: false,
              }),
        }),
      });
      toast.success(t("accounts.updated"));
      setEditOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endEdit();
    }
  }

  async function archive(id: string) {
    if (mutating) return;
    if (!window.confirm(t("accounts.archiveConfirm"))) return;
    setMenuId(null);
    if (!beginMutate()) return;
    try {
      await api(`/api/accounts/${id}`, { method: "DELETE" });
      toast.success(t("accounts.archivedToast"));
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endMutate();
    }
  }

  async function restore(id: string) {
    if (mutating) return;
    setMenuId(null);
    if (!beginMutate()) return;
    try {
      await api(`/api/accounts/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: true }),
      });
      toast.success(t("accounts.restoredToast"));
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endMutate();
    }
  }

  function typeLabel(type: string) {
    if (type === "CASH") return t("accounts.typeCash");
    if (type === "BANK") return t("accounts.typeBank");
    if (type === "E_WALLET") return t("accounts.typeEWallet");
    if (type === "CREDIT_CARD") return t("accounts.typeCreditCard");
    return t("accounts.typeOther");
  }

  const typeOptions = (
    <>
      <option value="CASH">{t("accounts.typeCash")}</option>
      <option value="BANK">{t("accounts.typeBank")}</option>
      <option value="E_WALLET">{t("accounts.typeEWallet")}</option>
      <option value="CREDIT_CARD">{t("accounts.typeCreditCard")}</option>
      <option value="OTHER">{t("accounts.typeOther")}</option>
    </>
  );

  const filterTabs: Array<{ key: TypeFilter; label: string; count: number }> = [
    { key: "ALL", label: t("accounts.filterAll"), count: counts.ALL },
    { key: "CASH", label: t("accounts.typeCash"), count: counts.CASH },
    { key: "BANK", label: t("accounts.typeBank"), count: counts.BANK },
    {
      key: "CREDIT_CARD",
      label: t("accounts.typeCreditCard"),
      count: counts.CREDIT_CARD,
    },
    {
      key: "E_WALLET",
      label: t("accounts.typeEWallet"),
      count: counts.E_WALLET,
    },
    { key: "OTHER", label: t("accounts.typeOther"), count: counts.OTHER },
  ];

  const selectClass =
    "flex h-10 w-full rounded-xl border border-border bg-card px-3 text-sm";

  return (
    <div className="space-y-5 pb-8 md:space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            {t("accounts.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("accounts.subtitle")}
          </p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (v) {
              setFormCurrency("IDR");
              setCreateType("BANK");
            }
          }}
        >
          <DialogTrigger
            render={
              <Button className="gap-1.5 rounded-full touch-manipulation" />
            }
          >
            <Plus className="size-4" />
            {t("accounts.add")}
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t("accounts.newAccount")}</DialogTitle>
            </DialogHeader>
            <form className="space-y-3" onSubmit={onCreate}>
              <div className="space-y-2">
                <Label>{t("common.name")}</Label>
                <Input
                  name="name"
                  required
                  placeholder={t("accounts.namePlaceholder")}
                  className="h-10 rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label>{t("common.type")}</Label>
                <select
                  name="type"
                  className={selectClass}
                  value={createType}
                  onChange={(e) => setCreateType(e.target.value)}
                >
                  {typeOptions}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>{t("common.currency")}</Label>
                  <select
                    name="currency"
                    className={selectClass}
                    value={formCurrency}
                    onChange={(e) =>
                      setFormCurrency(e.target.value as Currency)
                    }
                  >
                    <option value="IDR">IDR</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>
                    {isCreditCard(createType)
                      ? t("accounts.outstanding")
                      : t("accounts.initialBalance")}
                  </Label>
                  <CurrencyAmountInput
                    name="initialBalance"
                    currency={formCurrency}
                    defaultValue={0}
                  />
                </div>
              </div>
              {isCreditCard(createType) ? (
                <div className="space-y-3 rounded-xl border border-border p-3">
                  <div className="space-y-2">
                    <Label>{t("accounts.creditLimit")}</Label>
                    <CurrencyAmountInput
                      name="creditLimit"
                      currency={formCurrency}
                      defaultValue={0}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("accounts.statementDue")}</Label>
                    <CurrencyAmountInput
                      name="statementDueAmount"
                      currency={formCurrency}
                      defaultValue={0}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("accounts.statementDueDay")}</Label>
                    <Input
                      name="statementDueDay"
                      type="number"
                      min={1}
                      max={31}
                      placeholder="15"
                      className="h-10 rounded-xl"
                    />
                  </div>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="debitMode"
                      className="mt-1"
                      defaultChecked
                    />
                    <span>
                      {t("accounts.debitMode")}
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {t("accounts.debitModeHint")}
                      </span>
                    </span>
                  </label>
                </div>
              ) : null}
              <Button
                type="submit"
                className="w-full rounded-full"
                disabled={creating}
              >
                {creating ? t("common.saving") : t("common.create")}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* KPI — balances from ledger via API */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="finora-surface p-4">
          <div className="mb-2 flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Wallet className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("accounts.kpiAssets")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-xl">
            {formatMoney(summary.assets, reportingCurrency, intlLocale)}
          </p>
        </div>
        <div className="finora-surface p-4">
          <div className="mb-2 flex size-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
            <TrendingUp className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("accounts.kpiCashBank")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-xl">
            {formatMoney(summary.cashBank, reportingCurrency, intlLocale)}
          </p>
        </div>
        <div className="finora-surface p-4">
          <div className="mb-2 flex size-8 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
            <CreditCardIcon className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("accounts.kpiLiabilities")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight text-destructive md:text-xl">
            {formatMoney(summary.liabilities, reportingCurrency, intlLocale)}
          </p>
        </div>
        <div className="finora-surface border-primary/30 bg-primary/10 p-4">
          <div className="mb-2 flex size-8 items-center justify-center rounded-lg bg-primary/20 text-primary">
            <Scale className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("accounts.kpiNetWorth")}
          </p>
          <p
            className={cn(
              "mt-1 text-lg font-semibold tabular-money tracking-tight md:text-xl",
              summary.netWorth < 0 ? "text-destructive" : "text-primary"
            )}
          >
            {formatMoney(summary.netWorth, reportingCurrency, intlLocale)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <section className="finora-surface space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap gap-1.5">
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setTypeFilter(tab.key);
                setShowArchived(false);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                typeFilter === tab.key && !showArchived
                  ? "border-primary/40 bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              showArchived
                ? "border-primary/40 bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            {t("accounts.filterArchived")}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("accounts.searchPlaceholder")}
              className="h-10 rounded-xl pl-9"
            />
          </div>
          <select
            className={cn(selectClass, "max-w-[12rem]")}
            value={sort}
            onChange={(e) => setSort(e.target.value as AccountSort)}
            aria-label={t("accounts.sortLabel")}
          >
            <option value="name-asc">{t("accounts.sortNameAsc")}</option>
            <option value="name-desc">{t("accounts.sortNameDesc")}</option>
            <option value="balance-desc">{t("accounts.sortBalanceDesc")}</option>
            <option value="balance-asc">{t("accounts.sortBalanceAsc")}</option>
            <option value="created-desc">{t("accounts.sortCreated")}</option>
          </select>
        </div>
      </section>

      {/* List */}
      {visible.length === 0 ? (
        <div className="finora-surface flex min-h-28 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
          {t("accounts.empty")}
        </div>
      ) : (
        <section className="finora-surface overflow-visible">
          <ul>
            {visible.map((a) => {
              const visual = resolveAccountVisual(a.name, a.type);
              const Icon = visual.icon;
              const available =
                isCreditCard(a.type) && (a.creditLimit ?? 0) > 0
                  ? Math.max(0, (a.creditLimit ?? 0) - a.currentBalance)
                  : null;
              return (
                <li
                  key={a._id}
                  className={cn(
                    "flex items-start gap-3 border-b border-border/50 px-4 py-3.5 last:border-0 sm:items-center",
                    !a.isActive && "opacity-70"
                  )}
                >
                  <div
                    className={cn(
                      "relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl",
                      visual.bg,
                      visual.fg
                    )}
                  >
                    {visual.logo ? (
                      <Image
                        src={visual.logo}
                        alt=""
                        width={40}
                        height={40}
                        className="size-9 object-contain"
                        unoptimized
                      />
                    ) : (
                      <Icon className="size-5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-snug break-words">
                          {a.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={a.isActive ? "secondary" : "outline"}
                            className="text-[10px]"
                          >
                            {a.isActive
                              ? t("common.active")
                              : t("common.archived")}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {typeLabel(a.type)} · {a.currency}
                          </span>
                          {isCreditCard(a.type) && a.debitMode ? (
                            <span className="text-xs text-muted-foreground">
                              {t("accounts.debitModeShort")}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {isCreditCard(a.type) ? (
                          <p className="text-[10px] font-medium text-muted-foreground">
                            {t("accounts.outstanding")}
                          </p>
                        ) : null}
                        <p
                          className={cn(
                            "whitespace-nowrap text-sm font-semibold tabular-nums",
                            isCreditCard(a.type) && "text-destructive"
                          )}
                        >
                          {formatMoney(a.currentBalance, a.currency, intlLocale)}
                        </p>
                      </div>
                    </div>
                    {isCreditCard(a.type) ? (
                      <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                        {t("accounts.creditLimit")}:{" "}
                        {formatMoney(
                          a.creditLimit ?? 0,
                          a.currency,
                          intlLocale
                        )}
                        {available != null
                          ? ` · ${t("accounts.availableCredit")}: ${formatMoney(available, a.currency, intlLocale)}`
                          : ""}
                      </p>
                    ) : null}
                  </div>
                  <div className="hidden shrink-0 items-center gap-1 sm:flex">
                    <Link
                      href={`/transactions?accountId=${a._id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "rounded-full"
                      )}
                    >
                      <ArrowLeftRight className="mr-1 size-3.5" />
                      {t("nav.transactions")}
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9 rounded-full"
                      onClick={() => setEditOpen(a._id)}
                      aria-label={t("common.edit")}
                    >
                      <Pencil className="size-4" />
                    </Button>
                  </div>
                  <div className="relative shrink-0 self-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9 rounded-full"
                      onClick={() =>
                        setMenuId((id) => (id === a._id ? null : a._id))
                      }
                      aria-label={t("common.more")}
                    >
                      <MoreHorizontal className="size-4" />
                    </Button>
                    {menuId === a._id ? (
                      <div className="absolute right-0 bottom-full z-40 mb-1 min-w-[9rem] overflow-hidden rounded-xl border border-border bg-[#0f1915] py-1 shadow-xl sm:top-full sm:bottom-auto sm:mt-1 sm:mb-0">
                        <Link
                          href={`/transactions?accountId=${a._id}`}
                          className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-muted/40 sm:hidden"
                          onClick={() => setMenuId(null)}
                        >
                          <ArrowLeftRight className="size-3.5" />
                          {t("nav.transactions")}
                        </Link>
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/40"
                          onClick={() => {
                            setMenuId(null);
                            setEditOpen(a._id);
                          }}
                        >
                          <Pencil className="size-3.5" />
                          {t("common.edit")}
                        </button>
                        {a.isActive ? (
                          <button
                            type="button"
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-destructive hover:bg-muted/40 disabled:pointer-events-none disabled:opacity-50"
                            disabled={mutating}
                            onClick={() => void archive(a._id)}
                          >
                            {t("accounts.archive")}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/40 disabled:pointer-events-none disabled:opacity-50"
                            disabled={mutating}
                            onClick={() => void restore(a._id)}
                          >
                            {t("accounts.restore")}
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Edit dialog */}
      <Dialog
        open={!!editing}
        onOpenChange={(v) => {
          if (!v) setEditOpen(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          {editing ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t("common.editNamed", { name: editing.name })}
                </DialogTitle>
              </DialogHeader>
              <form
                key={
                  editing._id +
                  String(editing.currentBalance) +
                  editing.name +
                  editing.type
                }
                className="space-y-3"
                onSubmit={(e) => onEdit(e, editing)}
              >
                <div className="space-y-2">
                  <Label>{t("common.name")}</Label>
                  <Input
                    name="name"
                    required
                    defaultValue={editing.name}
                    className="h-10 rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("common.type")}</Label>
                  <select
                    name="type"
                    className={selectClass}
                    defaultValue={editing.type}
                  >
                    {typeOptions}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>
                    {isCreditCard(editing.type)
                      ? t("accounts.outstanding")
                      : t("accounts.currentBalance")}
                  </Label>
                  <CurrencyAmountInput
                    name="currentBalance"
                    currency={editing.currency}
                    defaultValue={fromMinorUnits(
                      editing.currentBalance,
                      editing.currency
                    )}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    {isCreditCard(editing.type)
                      ? t("accounts.ccOutstandingHint")
                      : t("accounts.balanceHint")}
                  </p>
                </div>
                {isCreditCard(editing.type) ? (
                  <div className="space-y-3 rounded-xl border border-border p-3">
                    <div className="space-y-2">
                      <Label>{t("accounts.creditLimit")}</Label>
                      <CurrencyAmountInput
                        name="creditLimit"
                        currency={editing.currency}
                        defaultValue={fromMinorUnits(
                          editing.creditLimit ?? 0,
                          editing.currency
                        )}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("accounts.statementDue")}</Label>
                      <CurrencyAmountInput
                        name="statementDueAmount"
                        currency={editing.currency}
                        defaultValue={fromMinorUnits(
                          editing.statementDueAmount ?? 0,
                          editing.currency
                        )}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("accounts.statementDueDay")}</Label>
                      <Input
                        name="statementDueDay"
                        type="number"
                        min={1}
                        max={31}
                        defaultValue={editing.statementDueDay ?? ""}
                        className="h-10 rounded-xl"
                      />
                    </div>
                    <label className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="debitMode"
                        className="mt-1"
                        defaultChecked={Boolean(editing.debitMode)}
                      />
                      <span>
                        {t("accounts.debitMode")}
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {t("accounts.debitModeHint")}
                        </span>
                      </span>
                    </label>
                  </div>
                ) : null}
                <Button
                  type="submit"
                  className="w-full rounded-full"
                  disabled={savingEdit}
                >
                  {savingEdit ? t("common.saving") : t("common.save")}
                </Button>
              </form>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
