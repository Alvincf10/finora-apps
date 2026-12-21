"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { api, peekApiCache } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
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
import { formatChangePct } from "@/lib/financial/change-pct";
import { resolveBudgetCategoryVisual } from "@/lib/budget-category-ui";
import { cn } from "@/lib/utils";

type PeriodPreset =
  | "current"
  | "month"
  | "prevMonth"
  | "last7"
  | "last30"
  | "previous"
  | "custom";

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
  notes?: string;
  date: string;
  accountId?: { _id?: string; name?: string; currency?: Currency };
  categoryId?: { _id?: string; name?: string; type?: string };
  counterpartyAccountId?: { _id?: string; name?: string };
};

type TxSummary = {
  income: number;
  expense: number;
  transfer: number;
  transferCount: number;
  count: number;
  incomeChangePercent: number | null;
  expenseChangePercent: number | null;
};

type TxListResponse = {
  items: Tx[];
  total: number;
  limit: number;
  skip: number;
  hasMore: boolean;
  summary: TxSummary | null;
};

type TxType = "INCOME" | "EXPENSE" | "TRANSFER";

const PAGE_SIZE = 50;

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function toDateTimeLocalValue(value?: string | Date) {
  const d = value ? new Date(value) : new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function dayKey(value: string) {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatDayHeading(value: string, locale: string) {
  return new Date(value).toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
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

function listParams(filters: {
  q: string;
  type: string;
  accountId: string;
  categoryId: string;
  from: string;
  to: string;
  skip: number;
  summary?: boolean;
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
  if (filters.summary === false) params.set("summary", "0");
  return params;
}

function resolvePeriodRange(preset: Exclude<PeriodPreset, "custom">, paydayDay: number) {
  const now = new Date();
  if (preset === "current") {
    const cycle = getPayCycleBounds(paydayDay);
    return {
      from: toDateInputValue(cycle.start),
      to: toDateInputValue(cycle.end),
      label: cycle.label,
    };
  }
  if (preset === "previous") {
    const current = periodFromDate(paydayDay);
    const cycle = getPayCycleForPeriod(paydayDay, shiftPeriodRef(current, 1));
    return {
      from: toDateInputValue(cycle.start),
      to: toDateInputValue(cycle.end),
      label: cycle.label,
    };
  }
  if (preset === "month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return {
      from: toDateInputValue(start),
      to: toDateInputValue(end),
      label: start.toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
    };
  }
  if (preset === "prevMonth") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return {
      from: toDateInputValue(start),
      to: toDateInputValue(end),
      label: start.toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
    };
  }
  if (preset === "last7") {
    const end = now;
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return {
      from: toDateInputValue(start),
      to: toDateInputValue(end),
      label: `${toDateInputValue(start)} – ${toDateInputValue(end)}`,
    };
  }
  const end = now;
  const start = new Date(now);
  start.setDate(start.getDate() - 29);
  return {
    from: toDateInputValue(start),
    to: toDateInputValue(end),
    label: `${toDateInputValue(start)} – ${toDateInputValue(end)}`,
  };
}

function readCachedTransactionBoot(accountId: string) {
  const accounts = peekApiCache<Account[]>("/api/accounts");
  const categories = peekApiCache<Category[]>("/api/categories");
  const settings = peekApiCache<{ paydayDay?: number }>("/api/settings");
  if (!accounts || !categories || !settings) return null;
  const paydayDay = settings.paydayDay ?? 25;
  const range = resolvePeriodRange("current", paydayDay);
  const list = peekApiCache<TxListResponse>(
    `/api/transactions?${listParams({
      q: "",
      type: "",
      accountId,
      categoryId: "",
      from: range.from,
      to: range.to,
      skip: 0,
    })}`
  );
  if (!list) return null;
  return {
    accounts: accounts.filter((a) => a.isActive),
    categories,
    paydayDay,
    range,
    list,
    accountId,
  };
}

function TxRowMenu({
  open,
  canEdit,
  onToggle,
  onClose,
  onEdit,
  onDelete,
}: {
  open: boolean;
  canEdit: boolean;
  onToggle: () => void;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuHeight = menuRef.current?.offsetHeight ?? 88;
      const menuWidth = menuRef.current?.offsetWidth ?? 136;
      const below = rect.bottom + 4;
      const top =
        below + menuHeight > window.innerHeight - 8
          ? Math.max(8, rect.top - menuHeight - 4)
          : below;
      const left = Math.min(
        window.innerWidth - menuWidth - 8,
        Math.max(8, rect.right - menuWidth)
      );
      setPos((prev) =>
        prev && prev.top === top && prev.left === left ? prev : { top, left }
      );
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, onClose]);

  return (
    <div className="relative shrink-0">
      <Button
        ref={buttonRef}
        type="button"
        size="icon"
        variant="ghost"
        className="size-9 rounded-full"
        onClick={onToggle}
        aria-label={t("common.more")}
        aria-expanded={open}
      >
        <MoreHorizontal className="size-4" />
      </Button>
      {open && pos
        ? createPortal(
            <div
              ref={menuRef}
              className="fixed z-[80] min-w-[8.5rem] overflow-hidden rounded-xl border border-border bg-[#0f1915] py-1 shadow-xl"
              style={{ top: pos.top, left: pos.left }}
            >
              {canEdit ? (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/40"
                  onClick={onEdit}
                >
                  <Pencil className="size-3.5" />
                  {t("common.edit")}
                </button>
              ) : null}
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-destructive hover:bg-muted/40"
                onClick={onDelete}
              >
                <Trash2 className="size-3.5" />
                {t("common.delete")}
              </button>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

function amountClass(type: string) {
  if (type === "INCOME") return "text-primary";
  if (type === "EXPENSE") return "text-destructive";
  if (type === "TRANSFER") return "text-sky-400";
  return "text-muted-foreground";
}

function amountPrefix(type: string) {
  if (type === "INCOME") return "+";
  if (type === "EXPENSE") return "−";
  return "";
}

function typeLabel(type: string, t: (key: string) => string) {
  if (type === "INCOME") return t("transactions.income");
  if (type === "EXPENSE") return t("transactions.expense");
  if (type === "TRANSFER") return t("transactions.transfer");
  return type;
}

function TypeIcon({ type }: { type: string }) {
  if (type === "INCOME") return <ArrowDownLeft className="size-4" />;
  if (type === "TRANSFER") return <ArrowLeftRight className="size-4" />;
  return <ArrowUpRight className="size-4" />;
}

export default function TransactionsPage() {
  const { t, intlLocale } = useI18n();
  const searchParams = useSearchParams();
  const [boot] = useState(() =>
    readCachedTransactionBoot(searchParams.get("accountId") ?? "")
  );
  const [txs, setTxs] = useState<Tx[]>(() => boot?.list.items ?? []);
  const [total, setTotal] = useState(() => boot?.list.total ?? 0);
  const [summary, setSummary] = useState<TxSummary | null>(
    () => boot?.list.summary ?? null
  );
  const [hasMore, setHasMore] = useState(() => boot?.list.hasMore ?? false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>(
    () => boot?.accounts ?? []
  );
  const [categories, setCategories] = useState<Category[]>(
    () => boot?.categories ?? []
  );

  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [accountId, setAccountId] = useState(() => boot?.accountId ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [from, setFrom] = useState(() => boot?.range.from ?? "");
  const [to, setTo] = useState(() => boot?.range.to ?? "");
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("current");
  const [periodLabel, setPeriodLabel] = useState(() => boot?.range.label ?? "");
  const [paydayDay, setPaydayDay] = useState(() => boot?.paydayDay ?? 25);
  const [menuTxId, setMenuTxId] = useState<string | null>(null);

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
  const { pending: savingCreate, begin: beginCreate, end: endCreate } =
    useSubmitLock();
  const { pending: savingEdit, begin: beginEdit, end: endEdit } =
    useSubmitLock();
  const [deleteTarget, setDeleteTarget] = useState<Tx | null>(null);
  const { pending: deleting, begin: beginDelete, end: endDelete } =
    useSubmitLock();

  const money = (amount: number, currency: Currency = "IDR") =>
    formatMoney(amount, currency, intlLocale);

  useEffect(() => {
    void (async () => {
      if (!boot) setLoading(true);
      try {
        const [accountList, categoryList, settings] = await Promise.all([
          api<Account[]>("/api/accounts"),
          api<Category[]>("/api/categories"),
          api<{ paydayDay?: number }>("/api/settings"),
        ]);
        const payday = settings.paydayDay ?? 25;
        const range = resolvePeriodRange("current", payday);
        const initialAccountId = searchParams.get("accountId") ?? "";
        setAccounts(accountList.filter((a) => a.isActive));
        setCategories(categoryList);
        setPaydayDay(payday);
        setPeriodPreset("current");
        setPeriodLabel(range.label);
        setFrom(range.from);
        setTo(range.to);
        setAccountId(initialAccountId);

        const data = await api<TxListResponse>(
          `/api/transactions?${listParams({
            q: "",
            type: "",
            accountId: initialAccountId,
            categoryId: "",
            from: range.from,
            to: range.to,
            skip: 0,
          })}`
        );
        setTxs(data.items);
        setTotal(data.total);
        setHasMore(data.hasMore);
        setSummary(data.summary);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : t("common.failed"));
      } finally {
        setLoading(false);
      }
    })();
    // Initial load only — URL account filter applied once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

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

  const grouped = useMemo(() => {
    const map = new Map<string, { date: string; items: Tx[]; net: number }>();
    for (const tx of txs) {
      const key = dayKey(tx.date);
      const row = map.get(key) ?? { date: tx.date, items: [], net: 0 };
      row.items.push(tx);
      if (tx.type === "INCOME") row.net += tx.amount;
      else if (tx.type === "EXPENSE") row.net -= tx.amount;
      map.set(key, row);
    }
    return [...map.values()];
  }, [txs]);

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
    else if (txs.length === 0) setLoading(true);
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
          summary: !append,
          ...overrides,
        })}`
      );
      setTxs((prev) => (append ? [...prev, ...data.items] : data.items));
      setTotal(data.total);
      setHasMore(data.hasMore);
      if (!append && data.summary) setSummary(data.summary);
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

  function exportCsv() {
    const lines = [
      ["date", "type", "description", "category", "account", "amount", "currency"].join(","),
      ...txs.map((tx) =>
        [
          new Date(tx.date).toISOString(),
          tx.type,
          JSON.stringify(tx.description ?? ""),
          JSON.stringify(tx.categoryId?.name ?? ""),
          JSON.stringify(tx.accountId?.name ?? ""),
          String(tx.amount),
          tx.currency,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finora-transactions-${from || "all"}-${to || "all"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingCreate) return;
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
    if (!beginCreate()) return;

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
          notes: form.get("notes") || undefined,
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
    } finally {
      endCreate();
    }
  }

  function openEdit(tx: Tx) {
    if (tx.type === "TRANSFER") {
      toast.error(t("transactions.transferNoEdit"));
      return;
    }
    setMenuTxId(null);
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
    if (!editing || savingEdit) return;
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
    if (!beginEdit()) return;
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
      endEdit();
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    if (!beginDelete()) return;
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
      endDelete();
    }
  }

  const selectClass =
    "flex h-10 w-full rounded-xl border border-border bg-card px-3 text-sm";

  return (
    <div className="space-y-5 pb-8 md:space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            {t("transactions.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("transactions.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="gap-1.5 rounded-full"
            onClick={exportCsv}
            disabled={txs.length === 0}
          >
            <Download className="size-4" />
            {t("transactions.export")}
          </Button>
          <Dialog
            open={open}
            onOpenChange={(v) => {
              if (!v && savingCreate) return;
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
              render={
                <Button className="gap-1.5 rounded-full touch-manipulation" />
              }
            >
              <Plus className="size-4" />
              {t("transactions.add")}
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{t("transactions.newTransaction")}</DialogTitle>
              </DialogHeader>
              <form
                key={open ? "open" : "closed"}
                className="space-y-4"
                onSubmit={onCreate}
              >
                <input type="hidden" name="type" value={formType} />
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-card p-1">
                  {(
                    [
                      ["EXPENSE", t("transactions.expense"), ArrowUpRight],
                      ["INCOME", t("transactions.income"), ArrowDownLeft],
                      ["TRANSFER", t("transactions.transfer"), ArrowLeftRight],
                    ] as const
                  ).map(([value, label, Icon]) => (
                    <button
                      key={value}
                      type="button"
                      className={cn(
                        "inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2.5 text-xs font-medium transition-colors",
                        formType === value
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                      onClick={() => setFormType(value)}
                    >
                      <Icon className="size-3.5" />
                      {label}
                    </button>
                  ))}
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
                </div>

                <div className="space-y-2">
                  <Label>
                    {formType === "TRANSFER"
                      ? t("transactions.fromAccount")
                      : t("common.account")}
                  </Label>
                  <select
                    name="accountId"
                    className={selectClass}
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
                      className={selectClass}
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
                      className={selectClass}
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
                  </div>
                )}

                <div className="space-y-2">
                  <Label>{t("common.date")}</Label>
                  <Input
                    name="date"
                    type="datetime-local"
                    required
                    defaultValue={toDateTimeLocalValue()}
                    className="h-10 rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("common.description")}</Label>
                  <Input
                    name="description"
                    placeholder={t("transactions.descriptionPlaceholder")}
                    className="h-10 rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("transactions.notes")}</Label>
                  <Input
                    name="notes"
                    placeholder={t("transactions.notesPlaceholder")}
                    className="h-10 rounded-xl"
                  />
                </div>

                <DialogFooter className="gap-2 sm:gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setOpen(false)}
                    disabled={savingCreate}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    type="submit"
                    className="rounded-full"
                    disabled={savingCreate || Boolean(formCcGuard?.blocked)}
                  >
                    {savingCreate
                      ? t("common.saving")
                      : t("transactions.saveTransaction")}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="finora-surface p-4">
          <p className="text-xs text-muted-foreground">
            {t("transactions.kpiIncome")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
            {summary ? money(summary.income) : loading ? "—" : money(0)}
          </p>
          <p
            className={cn(
              "mt-1 text-xs",
              (summary?.incomeChangePercent ?? 0) >= 0
                ? "text-primary"
                : "text-destructive"
            )}
          >
            {summary?.incomeChangePercent == null
              ? "—"
              : `${formatChangePct(summary.incomeChangePercent)} ${t("transactions.vsPrevPeriod")}`}
          </p>
        </div>
        <div className="finora-surface p-4">
          <p className="text-xs text-muted-foreground">
            {t("transactions.kpiExpense")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
            {summary ? money(summary.expense) : loading ? "—" : money(0)}
          </p>
          <p
            className={cn(
              "mt-1 text-xs",
              (summary?.expenseChangePercent ?? 0) > 0
                ? "text-destructive"
                : "text-primary"
            )}
          >
            {summary?.expenseChangePercent == null
              ? "—"
              : `${formatChangePct(summary.expenseChangePercent)} ${t("transactions.vsPrevPeriod")}`}
          </p>
        </div>
        <div className="finora-surface p-4">
          <p className="text-xs text-muted-foreground">
            {t("transactions.kpiTransfer")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-money tracking-tight md:text-2xl">
            {summary ? money(summary.transfer) : loading ? "—" : money(0)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("transactions.transferCount", {
              count: summary?.transferCount ?? 0,
            })}
          </p>
        </div>
        <div className="finora-surface border-primary/30 bg-primary/10 p-4">
          <p className="text-xs text-muted-foreground">
            {t("transactions.kpiCount")}
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums tracking-tight md:text-2xl">
            {summary?.count ?? (loading && total === 0 ? "—" : total)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {periodLabel || "—"}
          </p>
        </div>
      </div>

      {/* Filters */}
      <section className="finora-surface space-y-3 p-4 sm:p-5">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select
            className={selectClass}
            value={periodPreset}
            onChange={(e) =>
              applyPeriodPreset(e.target.value as PeriodPreset)
            }
            aria-label={t("transactions.period")}
          >
            <option value="current">{t("transactions.periodCurrent")}</option>
            <option value="month">{t("transactions.periodMonth")}</option>
            <option value="prevMonth">
              {t("transactions.periodPrevMonth")}
            </option>
            <option value="last7">{t("transactions.periodLast7")}</option>
            <option value="last30">{t("transactions.periodLast30")}</option>
            <option value="previous">
              {t("transactions.periodPrevious")}
            </option>
            <option value="custom">{t("transactions.periodCustom")}</option>
          </select>
          <select
            className={selectClass}
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            aria-label={t("common.account")}
          >
            <option value="">{t("transactions.allAccounts")}</option>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>
                {a.name}
              </option>
            ))}
          </select>
          <select
            className={selectClass}
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={type === "TRANSFER"}
            aria-label={t("common.category")}
          >
            <option value="">{t("transactions.allCategories")}</option>
            {filterCategoryOptions.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className={selectClass}
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setCategoryId("");
            }}
            aria-label={t("common.type")}
          >
            <option value="">{t("transactions.allTypes")}</option>
            <option value="INCOME">{t("transactions.income")}</option>
            <option value="EXPENSE">{t("transactions.expense")}</option>
            <option value="TRANSFER">{t("transactions.transfer")}</option>
          </select>
        </div>

        {periodPreset === "custom" ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-10 rounded-xl"
            />
            <Input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-10 rounded-xl"
            />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t("transactions.searchPlaceholder")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void applyFilters();
              }}
              className="h-10 rounded-xl pl-9"
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            className="rounded-full text-muted-foreground"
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
          >
            {t("transactions.clear")}
          </Button>
          <Button
            type="button"
            className="rounded-full"
            disabled={loading}
            onClick={() => void applyFilters()}
          >
            {t("transactions.apply")}
          </Button>
        </div>
      </section>

      {/* Timeline */}
      <div className="space-y-4">
        {grouped.length === 0 ? (
          <div className="finora-surface flex min-h-28 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
            {loading ? t("common.loading") : t("transactions.empty")}
          </div>
        ) : (
          grouped.map((group) => (
            <section key={dayKey(group.date)} className="finora-surface overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
                <p className="text-sm font-medium capitalize">
                  {formatDayHeading(group.date, intlLocale)}
                </p>
                <p
                  className={cn(
                    "text-sm font-medium tabular-nums",
                    group.net < 0
                      ? "text-destructive"
                      : group.net > 0
                        ? "text-primary"
                        : "text-muted-foreground"
                  )}
                >
                  {t("transactions.dayTotal")}{" "}
                  {group.net > 0 ? "+" : group.net < 0 ? "−" : ""}
                  {money(Math.abs(group.net))}
                </p>
              </div>
              <ul>
                {group.items.map((tx) => {
                  const visual = resolveBudgetCategoryVisual(
                    tx.categoryId?.name ?? tx.type
                  );
                  const Icon = visual.icon;
                  return (
                    <li
                      key={tx._id}
                      className="flex items-center gap-3 border-b border-border/40 px-4 py-3 last:border-0"
                    >
                      <div
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-xl",
                          tx.type === "INCOME"
                            ? "bg-primary/15 text-primary"
                            : tx.type === "TRANSFER"
                              ? "bg-sky-500/15 text-sky-400"
                              : `${visual.bg} ${visual.fg}`
                        )}
                      >
                        {tx.type === "INCOME" || tx.type === "TRANSFER" ? (
                          <TypeIcon type={tx.type} />
                        ) : (
                          <Icon className="size-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {txLabel(tx)}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[
                            tx.categoryId?.name,
                            tx.accountId?.name,
                            tx.type === "TRANSFER"
                              ? `→ ${tx.counterpartyAccountId?.name ?? ""}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <p
                        className={cn(
                          "shrink-0 text-sm font-semibold tabular-nums",
                          amountClass(tx.type)
                        )}
                      >
                        {amountPrefix(tx.type)}
                        {money(tx.amount, tx.currency)}
                      </p>
                      <TxRowMenu
                        open={menuTxId === tx._id}
                        canEdit={tx.type !== "TRANSFER"}
                        onToggle={() =>
                          setMenuTxId((id) =>
                            id === tx._id ? null : tx._id
                          )
                        }
                        onClose={() => setMenuTxId(null)}
                        onEdit={() => openEdit(tx)}
                        onDelete={() => {
                          setMenuTxId(null);
                          setDeleteTarget(tx);
                        }}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>

      {hasMore ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            className="rounded-full touch-manipulation"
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

      {/* Edit */}
      <Dialog
        open={editOpen}
        onOpenChange={(v) => {
          if (!v && savingEdit) return;
          setEditOpen(v);
          if (!v) setEditing(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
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
                  className={selectClass}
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
                  className={selectClass}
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
                  className="h-10 rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label>{t("common.description")}</Label>
                <Input
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder={t("transactions.optionalPlaceholder")}
                  className="h-10 rounded-xl"
                />
              </div>
              <Button
                type="submit"
                className="w-full rounded-full"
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

      {/* Delete */}
      <Dialog
        open={deleteTarget != null}
        onOpenChange={(next) => {
          if (!next && !deleting) setDeleteTarget(null);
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
              className="rounded-full"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="rounded-full"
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
