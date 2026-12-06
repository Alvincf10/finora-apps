"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client-api";
import { formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CurrencyAmountInput } from "@/components/currency-amount-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useI18n } from "@/components/i18n-provider";
import {
  getPayCycleBounds,
  getPayCycleForPeriod,
  periodFromDate,
  shiftPeriodRef,
  toDateInputValue,
} from "@/lib/financial/pay-cycle-bounds";
import {
  ccSpendHeadroom,
  isCcExpenseBlocked,
} from "@/lib/financial/cc-spend-limit";

type PeriodPreset = "current" | "previous" | "last3" | "custom";

type Account = {
  _id: string;
  name: string;
  type: string;
  currency: Currency;
  currentBalance: number;
  creditLimit?: number;
  isActive: boolean;
};

type Category = { _id: string; name: string; type: string };

type Tx = {
  _id: string;
  type: string;
  amount: number;
  currency: Currency;
  description?: string;
  date: string;
  accountId?: { _id?: string; name?: string; currency?: Currency };
  categoryId?: { _id?: string; name?: string; type?: string };
  counterpartyAccountId?: { _id?: string; name?: string };
};

type TxListResponse = {
  items: Tx[];
  total: number;
  limit: number;
  skip: number;
  hasMore: boolean;
};

type TxType = "INCOME" | "EXPENSE" | "TRANSFER";

const PAGE_SIZE = 50;

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

/** Local `YYYY-MM-DDTHH:mm` for datetime-local inputs (avoids UTC day shift). */
function toDateTimeLocalValue(value?: string | Date) {
  const d = value ? new Date(value) : new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatTxDate(value: string, locale: string) {
  return new Date(value).toLocaleDateString(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function txLabel(tx: Tx) {
  return (
    tx.description ||
    tx.categoryId?.name ||
    (tx.type === "TRANSFER"
      ? `→ ${tx.counterpartyAccountId?.name ?? ""}`
      : tx.type)
  );
}

function txMeta(tx: Tx, t: (key: string) => string) {
  const parts = [
    typeLabel(tx.type, t),
    tx.categoryId?.name,
    tx.accountId?.name,
  ].filter(Boolean);
  return parts.join(" · ");
}

function listParams(filters: {
  q: string;
  type: string;
  accountId: string;
  categoryId: string;
  from: string;
  to: string;
  skip: number;
}) {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.type) params.set("type", filters.type);
  if (filters.accountId) params.set("accountId", filters.accountId);
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  params.set("limit", String(PAGE_SIZE));
  params.set("skip", String(filters.skip));
  return params;
}

function resolvePeriodRange(
  preset: Exclude<PeriodPreset, "custom">,
  paydayDay: number
) {
  const current = periodFromDate(paydayDay);
  if (preset === "current") {
    const cycle = getPayCycleBounds(paydayDay);
    return {
      from: toDateInputValue(cycle.start),
      to: toDateInputValue(cycle.end),
      label: cycle.label,
    };
  }
  if (preset === "previous") {
    const cycle = getPayCycleForPeriod(paydayDay, shiftPeriodRef(current, 1));
    return {
      from: toDateInputValue(cycle.start),
      to: toDateInputValue(cycle.end),
      label: cycle.label,
    };
  }
  const oldest = getPayCycleForPeriod(paydayDay, shiftPeriodRef(current, 2));
  const newest = getPayCycleBounds(paydayDay);
  const label = `${oldest.start.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  })} – ${newest.end.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
  return {
    from: toDateInputValue(oldest.start),
    to: toDateInputValue(newest.end),
    label,
  };
}

function amountClass(type: string) {
  if (type === "INCOME") return "text-emerald-800 dark:text-emerald-300";
  if (type === "EXPENSE") return "text-rose-700 dark:text-rose-400";
  return "";
}

function amountPrefix(type: string) {
  if (type === "INCOME") return "+";
  if (type === "EXPENSE") return "−";
  return "";
}

function typeLabel(
  type: string,
  t: (key: string) => string
) {
  if (type === "INCOME") return t("transactions.income");
  if (type === "EXPENSE") return t("transactions.expense");
  if (type === "TRANSFER") return t("transactions.transfer");
  return type;
}

export default function TransactionsPage() {
  const { t, intlLocale } = useI18n();
  const [txs, setTxs] = useState<Tx[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("current");
  const [periodLabel, setPeriodLabel] = useState("");
  const [paydayDay, setPaydayDay] = useState(25);

  const [open, setOpen] = useState(false);
  const [formType, setFormType] = useState<TxType>("EXPENSE");
  const [formAccountId, setFormAccountId] = useState("");
  const [formCurrency, setFormCurrency] = useState<Currency>("IDR");
  const [formAmountMajor, setFormAmountMajor] = useState(0);

  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<Tx | null>(null);
  const [editAccountId, setEditAccountId] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editCurrency, setEditCurrency] = useState<Currency>("IDR");
  const [editAmountMajor, setEditAmountMajor] = useState(0);
  const [editDate, setEditDate] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Tx | null>(null);
  const [deleting, setDeleting] = useState(false);

  const money = (amount: number, currency: Currency) =>
    formatMoney(amount, currency, intlLocale);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const [accountList, categoryList, settings] = await Promise.all([
          api<Account[]>("/api/accounts"),
          api<Category[]>("/api/categories"),
          api<{ paydayDay?: number }>("/api/settings"),
        ]);
        const payday = settings.paydayDay ?? 25;
        const range = resolvePeriodRange("current", payday);
        setAccounts(accountList.filter((a) => a.isActive));
        setCategories(categoryList);
        setPaydayDay(payday);
        setPeriodPreset("current");
        setPeriodLabel(range.label);
        setFrom(range.from);
        setTo(range.to);

        const data = await api<TxListResponse>(
          `/api/transactions?${listParams({
            q: "",
            type: "",
            accountId: "",
            categoryId: "",
            from: range.from,
            to: range.to,
            skip: 0,
          })}`
        );
        setTxs(data.items);
        setTotal(data.total);
        setHasMore(data.hasMore);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : t("common.failed"));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const incomeCategories = useMemo(
    () => categories.filter((c) => c.type === "INCOME"),
    [categories]
  );
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === "EXPENSE"),
    [categories]
  );
  const categoryOptions =
    formType === "INCOME" ? incomeCategories : expenseCategories;

  const filterCategoryOptions = useMemo(() => {
    if (type === "INCOME") return incomeCategories;
    if (type === "EXPENSE") return expenseCategories;
    return categories;
  }, [type, incomeCategories, expenseCategories, categories]);

  const editCategoryOptions = useMemo(() => {
    if (!editing) return [];
    return editing.type === "INCOME" ? incomeCategories : expenseCategories;
  }, [editing, incomeCategories, expenseCategories]);

  const editAccountOptions = useMemo(() => {
    const list = [...accounts];
    const currentId = editing?.accountId?._id;
    if (
      currentId &&
      !list.some((a) => a._id === currentId) &&
      editing?.accountId?.name
    ) {
      list.unshift({
        _id: currentId,
        name: editing.accountId.name,
        type: "UNKNOWN",
        currency: editing.accountId.currency ?? editing.currency,
        currentBalance: 0,
        isActive: false,
      });
    }
    return list;
  }, [accounts, editing]);

  const formCcGuard = useMemo(() => {
    if (formType !== "EXPENSE") return null;
    const account = accounts.find((a) => a._id === formAccountId);
    if (!account || account.type !== "CREDIT_CARD") return null;
    const amountMinor = toMinorUnits(formAmountMajor, formCurrency);
    const headroom = ccSpendHeadroom(account) ?? 0;
    const blocked = isCcExpenseBlocked(account, amountMinor);
    return { blocked, headroom, currency: account.currency };
  }, [formType, formAccountId, formAmountMajor, formCurrency, accounts]);

  const editCcGuard = useMemo(() => {
    if (!editing || editing.type !== "EXPENSE") return null;
    const account = editAccountOptions.find((a) => a._id === editAccountId);
    if (!account || account.type !== "CREDIT_CARD") return null;
    const amountMinor = toMinorUnits(editAmountMajor, editCurrency);
    const sameCard = editing.accountId?._id === editAccountId;
    const released = sameCard ? editing.amount : 0;
    const headroom = ccSpendHeadroom(account, released) ?? 0;
    const blocked = isCcExpenseBlocked(account, amountMinor, released);
    return { blocked, headroom, currency: account.currency };
  }, [
    editing,
    editAccountId,
    editAmountMajor,
    editCurrency,
    editAccountOptions,
  ]);

  function resetFormDefaults(accountList: Account[] = accounts) {
    setFormType("EXPENSE");
    const first = accountList[0];
    setFormAccountId(first?._id ?? "");
    setFormCurrency(first?.currency ?? "IDR");
    setFormAmountMajor(0);
  }

  function clearFilters() {
    const range = resolvePeriodRange("current", paydayDay);
    setQ("");
    setType("");
    setAccountId("");
    setCategoryId("");
    setPeriodPreset("current");
    setPeriodLabel(range.label);
    setFrom(range.from);
    setTo(range.to);
    return { from: range.from, to: range.to };
  }

  async function fetchList(
    skip: number,
    append: boolean,
    overrides?: Partial<{
      q: string;
      type: string;
      accountId: string;
      categoryId: string;
      from: string;
      to: string;
    }>
  ) {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const data = await api<TxListResponse>(
        `/api/transactions?${listParams({
          q,
          type,
          accountId,
          categoryId,
          from,
          to,
          skip,
          ...overrides,
        })}`
      );
      setTxs((prev) => (append ? [...prev, ...data.items] : data.items));
      setTotal(data.total);
      setHasMore(data.hasMore);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.failed"));
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  }

  function applyFilters() {
    return fetchList(0, false);
  }

  function applyPeriodPreset(preset: PeriodPreset) {
    setPeriodPreset(preset);
    if (preset === "custom") return;
    const range = resolvePeriodRange(preset, paydayDay);
    setPeriodLabel(range.label);
    setFrom(range.from);
    setTo(range.to);
    void fetchList(0, false, { from: range.from, to: range.to });
  }

  function loadMore() {
    return fetchList(txs.length, true);
  }

  function refreshList() {
    return fetchList(0, false);
  }

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (formCcGuard?.blocked) {
      toast.error(
        formCcGuard.headroom <= 0
          ? t("transactions.ccLimitZero")
          : t("transactions.ccLimitExceeded", {
              available: money(formCcGuard.headroom, formCcGuard.currency),
            })
      );
      return;
    }
    const form = new FormData(e.currentTarget);
    const txType = String(form.get("type")) as TxType;
    const currency = String(form.get("currency")) as Currency;
    const major = Number(form.get("amount"));
    const accountIdValue = String(form.get("accountId") || "");
    if (!accountIdValue) {
      toast.error(t("transactions.selectAccountFirst"));
      return;
    }

    try {
      const created = await api<{
        incomeSaveSuggestion?: {
          suggestAmount: number;
          rate: number;
          goalName: string;
          currency: Currency;
        } | null;
      }>("/api/transactions", {
        method: "POST",
        body: JSON.stringify({
          type: txType,
          amount: toMinorUnits(major, currency),
          currency,
          accountId: accountIdValue,
          toAccountId:
            txType === "TRANSFER"
              ? form.get("toAccountId") || undefined
              : undefined,
          categoryId:
            txType !== "TRANSFER"
              ? form.get("categoryId") || undefined
              : undefined,
          description: form.get("description") || undefined,
          date: form.get("date"),
        }),
      });
      toast.success(t("transactions.created"));
      const tip = created.incomeSaveSuggestion;
      if (tip) {
        toast.message(
          t("transactions.incomeSaveSuggest", {
            amount: formatMoney(tip.suggestAmount, tip.currency, intlLocale),
            pct: String(Math.round(tip.rate * 100)),
            goal: tip.goalName,
          })
        );
      }
      setOpen(false);
      await refreshList();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("common.failed")
      );
    }
  }

  function openEdit(tx: Tx) {
    if (tx.type === "TRANSFER") {
      toast.error(t("transactions.transferNoEdit"));
      return;
    }
    setEditing(tx);
    setEditAccountId(tx.accountId?._id ?? "");
    setEditCurrency(tx.currency);
    setEditAmountMajor(fromMinorUnits(tx.amount, tx.currency));
    setEditDate(toDateTimeLocalValue(tx.date));
    setEditDescription(tx.description ?? "");
    setEditCategoryId(tx.categoryId?._id ?? "");
    setEditOpen(true);
  }

  async function onEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    if (editCcGuard?.blocked) {
      toast.error(
        editCcGuard.headroom <= 0
          ? t("transactions.ccLimitZero")
          : t("transactions.ccLimitExceeded", {
              available: money(editCcGuard.headroom, editCcGuard.currency),
            })
      );
      return;
    }
    if (!editAccountId) {
      toast.error(t("transactions.selectAccountFirst"));
      return;
    }
    setSavingEdit(true);
    try {
      await api(`/api/transactions/${editing._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          amount: toMinorUnits(editAmountMajor, editCurrency),
          accountId: editAccountId,
          categoryId: editCategoryId || undefined,
          description: editDescription.trim() || undefined,
          date: editDate,
        }),
      });
      toast.success(t("transactions.updated"));
      setEditOpen(false);
      setEditing(null);
      await refreshList();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("common.failed")
      );
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await api(`/api/transactions/${deleteTarget._id}`, { method: "DELETE" });
      toast.success(t("transactions.deleted"));
      setDeleteTarget(null);
      await refreshList();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("common.failed")
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="hidden min-w-0 md:block">
          <h1 className="font-heading text-3xl font-semibold">
            {t("transactions.title")}
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            {t("transactions.subtitle")}
          </p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) return;
            resetFormDefaults();
            void (async () => {
              try {
                const accountList = (
                  await api<Account[]>("/api/accounts")
                ).filter((a) => a.isActive);
                setAccounts(accountList);
                resetFormDefaults(accountList);
              } catch (e) {
                toast.error(
                  e instanceof Error ? e.message : t("common.failed")
                );
              }
            })();
          }}
        >
          <DialogTrigger
            render={<Button className="w-full touch-manipulation sm:w-auto" />}
          >
            {t("transactions.add")}
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("transactions.newTransaction")}</DialogTitle>
            </DialogHeader>
            <form
              key={open ? "open" : "closed"}
              className="space-y-3"
              onSubmit={onCreate}
            >
              <div className="space-y-2">
                <Label>{t("common.type")}</Label>
                <select
                  name="type"
                  className="flex h-9 w-full rounded-md border px-3 text-sm"
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as TxType)}
                >
                  <option value="INCOME">{t("transactions.income")}</option>
                  <option value="EXPENSE">{t("transactions.expense")}</option>
                  <option value="TRANSFER">{t("transactions.transfer")}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>{t("common.amount")}</Label>
                  <CurrencyAmountInput
                    name="amount"
                    currency={formCurrency}
                    value={formAmountMajor}
                    onValueChange={setFormAmountMajor}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("common.currency")}</Label>
                  <select
                    name="currency"
                    className="flex h-9 w-full rounded-md border px-3 text-sm"
                    value={formCurrency}
                    onChange={(e) =>
                      setFormCurrency(e.target.value as Currency)
                    }
                  >
                    <option value="IDR">IDR</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>
                  {formType === "TRANSFER"
                    ? t("transactions.fromAccount")
                    : t("common.account")}
                </Label>
                <select
                  name="accountId"
                  className="flex h-9 w-full rounded-md border px-3 text-sm"
                  required
                  value={formAccountId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setFormAccountId(id);
                    const account = accounts.find((a) => a._id === id);
                    if (account) setFormCurrency(account.currency);
                  }}
                >
                  <option value="" disabled>
                    {t("transactions.selectAccount")}
                  </option>
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
                {accounts.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t("transactions.noActiveAccounts")}
                  </p>
                ) : null}
                {formCcGuard ? (
                  <p className="text-xs text-muted-foreground">
                    {t("transactions.ccAvailableLabel", {
                      available: money(
                        formCcGuard.headroom,
                        formCcGuard.currency
                      ),
                    })}
                  </p>
                ) : null}
                {formCcGuard?.blocked ? (
                  <p
                    role="alert"
                    className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    {formCcGuard.headroom <= 0
                      ? t("transactions.ccLimitZero")
                      : t("transactions.ccLimitExceeded", {
                          available: money(
                            formCcGuard.headroom,
                            formCcGuard.currency
                          ),
                        })}
                  </p>
                ) : null}
              </div>
              {formType === "TRANSFER" ? (
                <div className="space-y-2">
                  <Label>{t("transactions.toAccount")}</Label>
                  <select
                    name="toAccountId"
                    className="flex h-9 w-full rounded-md border px-3 text-sm"
                    required
                    defaultValue=""
                  >
                    <option value="" disabled>
                      {t("transactions.selectToAccount")}
                    </option>
                    {accounts
                      .filter((a) => a._id !== formAccountId)
                      .map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.name} ({a.currency})
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>{t("common.category")}</Label>
                  <select
                    name="categoryId"
                    className="flex h-9 w-full rounded-md border px-3 text-sm"
                    required
                    defaultValue=""
                  >
                    <option value="" disabled>
                      {t("transactions.selectCategory")}
                    </option>
                    {categoryOptions.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {categoryOptions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {t("transactions.noCategoriesForType", {
                        type:
                          formType === "INCOME"
                            ? t("transactions.income").toLowerCase()
                            : t("transactions.expense").toLowerCase(),
                      })}
                    </p>
                  ) : null}
                </div>
              )}
              <div className="space-y-2">
                <Label>{t("common.date")}</Label>
                <Input
                  name="date"
                  type="datetime-local"
                  required
                  defaultValue={toDateTimeLocalValue()}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("common.description")}</Label>
                <Input
                  name="description"
                  placeholder={t("transactions.optionalPlaceholder")}
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={Boolean(formCcGuard?.blocked)}
              >
                {t("common.save")}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="max-md:border-0 max-md:bg-surface-container-lowest max-md:shadow-none dark:max-md:bg-surface-container">
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 pb-4">
          <CardTitle>{t("transactions.filters")}</CardTitle>
          <p className="text-sm text-muted-foreground tabular-nums">
            {loading
              ? t("common.loading")
              : t("transactions.countLabel", { count: total })}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <Label htmlFor="filter-period">{t("transactions.period")}</Label>
              <select
                id="filter-period"
                className="flex h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                value={periodPreset}
                onChange={(e) =>
                  applyPeriodPreset(e.target.value as PeriodPreset)
                }
              >
                <option value="current">{t("transactions.periodCurrent")}</option>
                <option value="previous">
                  {t("transactions.periodPrevious")}
                </option>
                <option value="last3">{t("transactions.periodLast3")}</option>
                <option value="custom">{t("transactions.periodCustom")}</option>
              </select>
              {periodPreset !== "custom" && periodLabel ? (
                <p className="text-xs text-muted-foreground">
                  {t("transactions.periodHint", { label: periodLabel })}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-q">{t("common.search")}</Label>
              <Input
                id="filter-q"
                placeholder={t("transactions.searchPlaceholder")}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void applyFilters();
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-type">{t("common.type")}</Label>
              <select
                id="filter-type"
                className="flex h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setCategoryId("");
                }}
              >
                <option value="">{t("transactions.allTypes")}</option>
                <option value="INCOME">{t("transactions.income")}</option>
                <option value="EXPENSE">{t("transactions.expense")}</option>
                <option value="TRANSFER">{t("transactions.transfer")}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-account">{t("common.account")}</Label>
              <select
                id="filter-account"
                className="flex h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                <option value="">{t("transactions.allAccounts")}</option>
                {accounts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-category">{t("common.category")}</Label>
              <select
                id="filter-category"
                className="flex h-9 w-full rounded-md border bg-transparent px-3 text-sm disabled:opacity-50"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                disabled={type === "TRANSFER"}
              >
                <option value="">{t("transactions.allCategories")}</option>
                {filterCategoryOptions.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            {periodPreset === "custom" ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="filter-from">{t("common.from")}</Label>
                  <Input
                    id="filter-from"
                    type="date"
                    value={from}
                    onChange={(e) => {
                      setPeriodPreset("custom");
                      setFrom(e.target.value);
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="filter-to">{t("common.to")}</Label>
                  <Input
                    id="filter-to"
                    type="date"
                    value={to}
                    onChange={(e) => {
                      setPeriodPreset("custom");
                      setTo(e.target.value);
                    }}
                  />
                </div>
              </>
            ) : null}
          </div>
          <div className="flex items-center gap-2 border-t pt-4">
            <Button
              variant="outline"
              size="sm"
              className="touch-manipulation"
              onClick={() => void applyFilters()}
              disabled={loading}
            >
              {t("transactions.apply")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="touch-manipulation text-muted-foreground"
              onClick={() => {
                const range = clearFilters();
                void fetchList(0, false, {
                  q: "",
                  type: "",
                  accountId: "",
                  categoryId: "",
                  from: range.from,
                  to: range.to,
                });
              }}
              disabled={loading}
            >
              {t("transactions.clear")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Mobile clean list */}
      <div className="space-y-2 md:hidden">
        {txs.length === 0 ? (
          <div className="mobile-tile px-4 py-8 text-center text-sm text-on-surface-variant">
            {loading ? t("common.loading") : t("transactions.empty")}
          </div>
        ) : (
          txs.map((tx) => (
            <div
              key={tx._id}
              className="mobile-tile flex items-center gap-3 px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{txLabel(tx)}</p>
                <p className="truncate text-xs text-on-surface-variant">
                  {formatTxDate(tx.date, intlLocale)} · {txMeta(tx, t)}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className={`font-mono text-sm font-medium ${amountClass(tx.type)}`}>
                  {amountPrefix(tx.type)}
                  {money(tx.amount, tx.currency)}
                </p>
                <div className="mt-1 flex justify-end gap-1">
                  {tx.type !== "TRANSFER" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 touch-manipulation text-xs"
                      onClick={() => openEdit(tx)}
                    >
                      {t("common.edit")}
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 touch-manipulation text-xs"
                    onClick={() => setDeleteTarget(tx)}
                  >
                    {t("common.delete")}
                  </Button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop table */}
      <Card className="hidden md:block">
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.date")}</TableHead>
                <TableHead>{t("common.description")}</TableHead>
                <TableHead className="text-right">
                  {t("common.amount")}
                </TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {txs.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="py-8 text-center text-muted-foreground"
                  >
                    {loading ? t("common.loading") : t("transactions.empty")}
                  </TableCell>
                </TableRow>
              ) : (
                txs.map((tx) => (
                  <TableRow key={tx._id}>
                    <TableCell className="whitespace-nowrap align-top tabular-nums text-muted-foreground">
                      {formatTxDate(tx.date, intlLocale)}
                    </TableCell>
                    <TableCell className="min-w-0">
                      <p className="truncate font-medium">{txLabel(tx)}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {txMeta(tx, t)}
                      </p>
                    </TableCell>
                    <TableCell
                      className={`text-right align-top font-mono ${amountClass(tx.type)}`}
                    >
                      {amountPrefix(tx.type)}
                      {money(tx.amount, tx.currency)}
                    </TableCell>
                    <TableCell className="text-right align-top">
                      <div className="flex justify-end gap-1">
                        {tx.type !== "TRANSFER" ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(tx)}
                          >
                            {t("common.edit")}
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(tx)}
                        >
                          {t("common.delete")}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {hasMore ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            className="touch-manipulation"
            disabled={loadingMore}
            onClick={() => void loadMore()}
          >
            {loadingMore
              ? t("common.loading")
              : t("transactions.loadMoreCount", {
                  shown: txs.length,
                  total,
                })}
          </Button>
        </div>
      ) : null}

      <Dialog
        open={editOpen}
        onOpenChange={(v) => {
          setEditOpen(v);
          if (!v) setEditing(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("transactions.editTransaction")}</DialogTitle>
          </DialogHeader>
          {editing ? (
            <form className="space-y-3" onSubmit={onEdit}>
              <p className="text-sm text-muted-foreground">
                {typeLabel(editing.type, t)}
              </p>
              <div className="space-y-2">
                <Label>{t("common.account")}</Label>
                <select
                  className="flex h-9 w-full rounded-md border px-3 text-sm"
                  required
                  value={editAccountId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setEditAccountId(id);
                    const account = editAccountOptions.find(
                      (a) => a._id === id
                    );
                    if (account) setEditCurrency(account.currency);
                  }}
                >
                  <option value="" disabled>
                    {t("transactions.selectAccount")}
                  </option>
                  {editAccountOptions.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
                {editCcGuard ? (
                  <p className="text-xs text-muted-foreground">
                    {t("transactions.ccAvailableLabel", {
                      available: money(
                        editCcGuard.headroom,
                        editCcGuard.currency
                      ),
                    })}
                  </p>
                ) : null}
                {editCcGuard?.blocked ? (
                  <p
                    role="alert"
                    className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    {editCcGuard.headroom <= 0
                      ? t("transactions.ccLimitZero")
                      : t("transactions.ccLimitExceeded", {
                          available: money(
                            editCcGuard.headroom,
                            editCcGuard.currency
                          ),
                        })}
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label>{t("common.amount")}</Label>
                <CurrencyAmountInput
                  currency={editCurrency}
                  value={editAmountMajor}
                  onValueChange={setEditAmountMajor}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>{t("common.category")}</Label>
                <select
                  className="flex h-9 w-full rounded-md border px-3 text-sm"
                  required
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                >
                  <option value="" disabled>
                    {t("transactions.selectCategory")}
                  </option>
                  {editCategoryOptions.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t("common.date")}</Label>
                <Input
                  type="datetime-local"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("common.description")}</Label>
                <Input
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder={t("transactions.optionalPlaceholder")}
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={savingEdit || Boolean(editCcGuard?.blocked)}
              >
                {savingEdit
                  ? t("common.saving")
                  : t("transactions.saveChanges")}
              </Button>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent showCloseButton={!deleting}>
          <DialogHeader>
            <DialogTitle>{t("transactions.deleteConfirmTitle")}</DialogTitle>
            <DialogDescription>
              {deleteTarget ? (
                <>
                  <span className="font-medium text-foreground">
                    {txLabel(deleteTarget)}
                  </span>
                  {" · "}
                  <span className="font-mono tabular-nums">
                    {money(deleteTarget.amount, deleteTarget.currency)}
                  </span>
                  <br />
                  {t("transactions.deleteConfirm")}
                </>
              ) : (
                t("transactions.deleteConfirm")
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="touch-manipulation"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="touch-manipulation"
              disabled={deleteTarget == null || deleting}
              onClick={() => {
                void confirmDelete();
              }}
            >
              {deleting ? t("common.saving") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
