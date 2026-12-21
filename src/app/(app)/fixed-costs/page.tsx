"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  Check,
  ChevronDown,
  Eye,
  LayoutList,
  Plus,
} from "lucide-react";
import { api, peekApiCache } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/money";
import {
  billDueStatus,
  clampDueDay,
  monthGrid,
  resolveBillVisual,
  type BillVisual,
} from "@/lib/fixed-cost-bill-ui";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";

type FixedCost = {
  _id: string;
  name: string;
  amount: number;
  currency: Currency;
  dueDay: number;
  isActive: boolean;
  notes?: string;
  paidThisCycle?: boolean;
  paidFromAccountId?: string;
  paidFromAccountName?: string;
  cycleLabel?: string;
};

type Account = {
  _id: string;
  name: string;
  type: string;
  currency: Currency;
  currentBalance: number;
  isActive: boolean;
};

function amountLabel(amount: number, currency: Currency, locale: string) {
  if (currency === "IDR") {
    return new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0,
    }).format(fromMinorUnits(amount, currency));
  }
  return formatMoney(amount, currency, locale);
}

function BrandMark({
  visual,
  size = "md",
}: {
  visual: BillVisual;
  size?: "sm" | "md";
}) {
  const Icon = visual.icon;
  const box =
    size === "sm"
      ? "size-8 rounded-lg p-1 md:size-10 md:rounded-xl md:p-1.5"
      : "size-12 rounded-2xl p-2 md:size-14";
  const iconSize = size === "sm" ? "size-4 md:size-5" : "size-6 md:size-7";

  if (visual.logo) {
    return (
      <span
        className={cn(
          "flex shrink-0 items-center justify-center bg-white shadow-sm",
          box
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={visual.logo}
          alt=""
          className="size-full object-contain"
          loading="lazy"
        />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center text-white",
        box
      )}
      style={{ background: visual.tone.iconBg }}
    >
      <Icon className={iconSize} strokeWidth={2} />
    </span>
  );
}

export default function FixedCostsPage() {
  const { t, intlLocale } = useI18n();
  const [items, setItems] = useState<FixedCost[]>(
    () => peekApiCache<FixedCost[]>("/api/fixed-costs") ?? []
  );
  const [accounts, setAccounts] = useState<Account[]>(() =>
    (peekApiCache<Account[]>("/api/accounts") ?? []).filter(
      (a) => a.isActive && ["BANK", "CASH", "E_WALLET"].includes(a.type)
    )
  );
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState<string | null>(null);
  const [sourceOpen, setSourceOpen] = useState<string | null>(null);
  const { pending: paying, begin: beginPay, end: endPay } = useSubmitLock();
  const { pending: creating, begin: beginCreate, end: endCreate } =
    useSubmitLock();
  const { pending: savingEdit, begin: beginEdit, end: endEdit } =
    useSubmitLock();
  const { pending: deleting, begin: beginDelete, end: endDelete } =
    useSubmitLock();
  const [formCurrency, setFormCurrency] = useState<Currency>("IDR");
  const [showSummary, setShowSummary] = useState(false);
  const [view, setView] = useState<"calendar" | "list">("calendar");

  const now = useMemo(() => new Date(), []);
  const year = now.getFullYear();
  const month = now.getMonth();
  const [selectedDay, setSelectedDay] = useState(now.getDate());

  async function load() {
    const [list, accountList] = await Promise.all([
      api<FixedCost[]>("/api/fixed-costs"),
      api<Account[]>("/api/accounts"),
    ]);
    setItems(list);
    setAccounts(
      accountList.filter(
        (a) => a.isActive && ["BANK", "CASH", "E_WALLET"].includes(a.type)
      )
    );
  }

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    const form = new FormData(e.currentTarget);
    const currency = String(form.get("currency")) as Currency;
    if (!beginCreate()) return;
    try {
      await api("/api/fixed-costs", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          amount: toMinorUnits(Number(form.get("amount")), currency),
          currency,
          dueDay: Number(form.get("dueDay")),
          notes: form.get("notes") || undefined,
        }),
      });
      toast.success(t("fixedCosts.created"));
      setOpen(false);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endCreate();
    }
  }

  async function onEdit(e: React.FormEvent<HTMLFormElement>, item: FixedCost) {
    e.preventDefault();
    if (savingEdit) return;
    const form = new FormData(e.currentTarget);
    if (!beginEdit()) return;
    try {
      await api(`/api/fixed-costs/${item._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.get("name"),
          amount: toMinorUnits(Number(form.get("amount")), item.currency),
          dueDay: Number(form.get("dueDay")),
          isActive: form.get("isActive") === "true",
          notes: form.get("notes") || undefined,
        }),
      });
      toast.success(t("fixedCosts.updated"));
      setEditOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endEdit();
    }
  }

  async function onDelete(id: string) {
    if (deleting) return;
    if (!beginDelete()) return;
    try {
      await api(`/api/fixed-costs/${id}`, { method: "DELETE" });
      toast.success(t("common.deleted"));
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endDelete();
    }
  }

  async function onPay(e: React.FormEvent<HTMLFormElement>, item: FixedCost) {
    e.preventDefault();
    if (paying) return;
    const form = new FormData(e.currentTarget);
    const accountId = String(form.get("accountId") || "");
    if (!accountId) {
      toast.error(t("fixedCosts.selectAccountFirst"));
      return;
    }
    const account = accounts.find((a) => a._id === accountId);
    if (!beginPay()) return;
    try {
      const result = await api<{
        alreadyPaidThisCycle?: boolean;
        fundingAccountId?: string;
        fundingBalance?: number;
      }>(`/api/fixed-costs/${item._id}/pay`, {
        method: "POST",
        body: JSON.stringify({
          accountId,
          amount: toMinorUnits(Number(form.get("amount")), item.currency),
          date: form.get("date") || undefined,
          notes: form.get("notes") || undefined,
        }),
      });
      if (result.alreadyPaidThisCycle) {
        toast.success(t("fixedCosts.alreadyPaid"));
      } else {
        toast.success(
          t("fixedCosts.paymentRecorded", {
            account: account?.name ?? "account",
            balance: formatMoney(
              result.fundingBalance ?? 0,
              item.currency,
              intlLocale
            ),
          })
        );
      }
      setPayOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endPay();
    }
  }

  async function onChangeSource(
    e: React.FormEvent<HTMLFormElement>,
    item: FixedCost
  ) {
    e.preventDefault();
    if (paying) return;
    const form = new FormData(e.currentTarget);
    const accountId = String(form.get("accountId") || "");
    if (!accountId) {
      toast.error(t("fixedCosts.selectAccountFirst"));
      return;
    }
    const account = accounts.find((a) => a._id === accountId);
    if (!beginPay()) return;
    try {
      const result = await api<{ fundingBalance?: number }>(
        `/api/fixed-costs/${item._id}/pay`,
        {
          method: "PATCH",
          body: JSON.stringify({ accountId }),
        }
      );
      toast.success(
        t("fixedCosts.changeSourceDone", {
          account: account?.name ?? "account",
          balance: formatMoney(
            result.fundingBalance ?? 0,
            item.currency,
            intlLocale
          ),
        })
      );
      setSourceOpen(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      endPay();
    }
  }

  const billsByDay = useMemo(() => {
    const map = new Map<number, FixedCost[]>();
    for (const item of items) {
      if (!item.isActive) continue;
      const day = clampDueDay(item.dueDay, year, month);
      const list = map.get(day) ?? [];
      list.push(item);
      map.set(day, list);
    }
    for (const [, list] of map) {
      list.sort(
        (a, b) =>
          Number(Boolean(a.paidThisCycle)) - Number(Boolean(b.paidThisCycle)) ||
          a.name.localeCompare(b.name)
      );
    }
    return map;
  }, [items, year, month]);

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const aPaid = a.paidThisCycle ? 1 : 0;
      const bPaid = b.paidThisCycle ? 1 : 0;
      if (aPaid !== bPaid) return aPaid - bPaid;
      if (a.isActive !== b.isActive) return Number(b.isActive) - Number(a.isActive);
      return a.dueDay - b.dueDay || a.name.localeCompare(b.name);
    });
  }, [items]);

  const dayItems = useMemo(() => {
    return billsByDay.get(selectedDay) ?? [];
  }, [billsByDay, selectedDay]);

  const displayItems = view === "calendar" ? dayItems : sortedItems;

  const dayTotal = dayItems
    .filter((i) => i.currency === "IDR")
    .reduce((sum, i) => sum + i.amount, 0);

  const activeTotal = items
    .filter((i) => i.isActive && i.currency === "IDR")
    .reduce((sum, i) => sum + i.amount, 0);
  const unpaidTotal = items
    .filter((i) => i.isActive && !i.paidThisCycle && i.currency === "IDR")
    .reduce((sum, i) => sum + i.amount, 0);

  const today = new Date().toISOString().slice(0, 10);
  const monthLabel = now.toLocaleDateString(intlLocale, {
    month: "short",
    year: "numeric",
  });
  const selectedLabel = new Date(year, month, selectedDay).toLocaleDateString(
    intlLocale,
    { weekday: "short", month: "short", day: "numeric" }
  );
  const grid = monthGrid(year, month);
  const weekdays = ["S", "M", "T", "W", "T", "F", "S"];

  function fundingAccountsFor(currency: Currency) {
    return accounts.filter((a) => a.currency === currency);
  }

  function preferredFundingAccountId(currency: Currency) {
    const list = fundingAccountsFor(currency);
    return (
      list.find((a) => /fixed/i.test(a.name))?._id ??
      list.find((a) => /bca/i.test(a.name))?._id ??
      list[0]?._id ??
      ""
    );
  }

  function renderBillCard(item: FixedCost, index: number) {
    const visual = resolveBillVisual(item.name, index, item.notes);
    const status = billDueStatus({
      dueDay: item.dueDay,
      paidThisCycle: item.paidThisCycle,
      isActive: item.isActive,
    });
    const muted = !item.isActive;

    return (
      <div
        key={item._id}
        className={cn(
          "relative rounded-[1.35rem] px-4 py-4 text-white shadow-[0_10px_28px_rgba(0,0,0,0.22)] md:rounded-[1.5rem] md:px-5 md:py-5",
          muted && "opacity-55"
        )}
        style={{
          background: visual.tone.bg,
        }}
      >
        <div className="flex items-start gap-3 md:gap-4">
          <BrandMark visual={visual} />

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-base font-semibold leading-tight md:text-lg">
                  {item.name}
                </p>
                <p className="mt-0.5 text-xs text-white/75 md:text-sm">
                  {visual.category}
                  {item.notes ? ` · ${item.notes}` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-base font-semibold tabular-nums leading-tight md:text-lg">
                  {amountLabel(item.amount, item.currency, intlLocale)}
                </p>
                <span className="mt-1 inline-flex rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-white md:text-xs">
                  {status.label}
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {item.isActive && item.paidThisCycle ? (
                <Dialog
                  open={sourceOpen === item._id}
                  onOpenChange={(v) => setSourceOpen(v ? item._id : null)}
                >
                  <DialogTrigger
                    render={
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8 rounded-full border-0 bg-white/15 text-white hover:bg-white/25"
                        disabled={
                          fundingAccountsFor(item.currency).length === 0
                        }
                      />
                    }
                  >
                    {t("fixedCosts.changeSource")}
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>
                        {t("fixedCosts.changeSourceTitle", {
                          name: item.name,
                        })}
                      </DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-muted-foreground">
                      {t("fixedCosts.changeSourceHint")}
                    </p>
                    <form
                      className="space-y-3"
                      onSubmit={(e) => onChangeSource(e, item)}
                    >
                      <div className="space-y-2">
                        <Label>{t("fixedCosts.selectAccount")}</Label>
                        <select
                          name="accountId"
                          required
                          defaultValue={
                            item.paidFromAccountId ||
                            preferredFundingAccountId(item.currency)
                          }
                          className="flex h-9 w-full rounded-md border px-3 text-sm"
                        >
                          {fundingAccountsFor(item.currency).map((a) => (
                            <option key={a._id} value={a._id}>
                              {a.name} ·{" "}
                              {formatMoney(
                                a.currentBalance,
                                a.currency,
                                intlLocale
                              )}
                            </option>
                          ))}
                        </select>
                      </div>
                      <Button
                        type="submit"
                        className="w-full rounded-full"
                        disabled={paying}
                      >
                        {paying
                          ? t("common.saving")
                          : t("fixedCosts.changeSource")}
                      </Button>
                    </form>
                  </DialogContent>
                </Dialog>
              ) : null}

              {item.isActive && !item.paidThisCycle ? (
                <Dialog
                  open={payOpen === item._id}
                  onOpenChange={(v) => setPayOpen(v ? item._id : null)}
                >
                  <DialogTrigger
                    render={
                      <Button
                        size="sm"
                        className="h-8 rounded-full border-0 bg-white text-black hover:bg-white/90"
                        disabled={
                          fundingAccountsFor(item.currency).length === 0
                        }
                      />
                    }
                  >
                    <Check className="size-3.5" />
                    {t("fixedCosts.pay")}
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>
                        {t("fixedCosts.payTitle", { name: item.name })}
                      </DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-muted-foreground">
                      {t("fixedCosts.payHint")}
                    </p>
                    <form
                      className="space-y-3"
                      onSubmit={(e) => onPay(e, item)}
                    >
                      <div className="space-y-2">
                        <Label>{t("fixedCosts.selectAccount")}</Label>
                        <select
                          name="accountId"
                          required
                          defaultValue={preferredFundingAccountId(
                            item.currency
                          )}
                          className="flex h-9 w-full rounded-md border px-3 text-sm"
                        >
                          {fundingAccountsFor(item.currency).map((a) => (
                            <option key={a._id} value={a._id}>
                              {a.name} ·{" "}
                              {formatMoney(
                                a.currentBalance,
                                a.currency,
                                intlLocale
                              )}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label>{t("common.amount")}</Label>
                        <CurrencyAmountInput
                          name="amount"
                          currency={item.currency}
                          required
                          defaultValue={fromMinorUnits(
                            item.amount,
                            item.currency
                          )}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>{t("fixedCosts.payDate")}</Label>
                        <Input
                          name="date"
                          type="date"
                          required
                          defaultValue={today}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>{t("common.notes")}</Label>
                        <Input
                          name="notes"
                          defaultValue={item.notes ?? ""}
                          placeholder={t("common.optional")}
                        />
                      </div>
                      <Button
                        type="submit"
                        className="w-full rounded-full"
                        disabled={paying}
                      >
                        {paying ? t("common.saving") : t("fixedCosts.pay")}
                      </Button>
                    </form>
                  </DialogContent>
                </Dialog>
              ) : null}

              <Dialog
                open={editOpen === item._id}
                onOpenChange={(v) => setEditOpen(v ? item._id : null)}
              >
                <DialogTrigger
                  render={
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-8 rounded-full border-0 bg-white/15 text-white hover:bg-white/25"
                    />
                  }
                >
                  {t("common.edit")}
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>
                      {t("common.editNamed", { name: item.name })}
                    </DialogTitle>
                  </DialogHeader>
                  <form
                    key={item._id + String(item.amount) + item.dueDay}
                    className="space-y-3"
                    onSubmit={(e) => onEdit(e, item)}
                  >
                    <div className="space-y-2">
                      <Label>{t("common.name")}</Label>
                      <Input name="name" required defaultValue={item.name} />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("common.amount")}</Label>
                      <CurrencyAmountInput
                        name="amount"
                        currency={item.currency}
                        required
                        defaultValue={fromMinorUnits(
                          item.amount,
                          item.currency
                        )}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("fixedCosts.dueDay")}</Label>
                      <Input
                        name="dueDay"
                        type="number"
                        min={1}
                        max={31}
                        required
                        defaultValue={item.dueDay}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("common.status")}</Label>
                      <select
                        name="isActive"
                        className="flex h-9 w-full rounded-md border px-3 text-sm"
                        defaultValue={item.isActive ? "true" : "false"}
                      >
                        <option value="true">{t("fixedCosts.statusOn")}</option>
                        <option value="false">
                          {t("fixedCosts.statusOff")}
                        </option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label>{t("common.notes")}</Label>
                      <Input name="notes" defaultValue={item.notes ?? ""} />
                    </div>
                    <Button
                      type="submit"
                      className="w-full rounded-full"
                      disabled={savingEdit}
                    >
                      {savingEdit
                        ? t("common.saving")
                        : t("common.saveChanges")}
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>

              <Button
                size="sm"
                variant="secondary"
                className="h-8 rounded-full border-0 bg-black/25 text-white hover:bg-black/40"
                disabled={deleting}
                onClick={() => onDelete(item._id)}
              >
                {deleting ? t("common.saving") : t("common.delete")}
              </Button>
            </div>

            {item.paidThisCycle && item.paidFromAccountName ? (
              <p className="mt-2 text-[11px] text-white/70">
                {t("fixedCosts.paidFrom", {
                  account: item.paidFromAccountName,
                })}
              </p>
            ) : (
              <p className="mt-2 text-[11px] text-white/70">
                {t("fixedCosts.dueEvery", { day: item.dueDay })}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
          {t("fixedCosts.title")}
        </h1>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground md:text-sm">
            {monthLabel} Monthly
            <ChevronDown className="size-3.5 opacity-70" />
          </span>
          <Button
            type="button"
            size="icon"
            variant={view === "list" ? "default" : "outline"}
            className="size-10 rounded-full"
            aria-label="List view"
            onClick={() => setView("list")}
          >
            <LayoutList className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant={view === "calendar" ? "default" : "outline"}
            className="size-10 rounded-full"
            aria-label="Calendar view"
            onClick={() => setView("calendar")}
          >
            <CalendarDays className="size-4" />
          </Button>
          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (v) setFormCurrency("IDR");
            }}
          >
            <DialogTrigger
              render={
                <Button
                  size="icon"
                  className="size-10 rounded-full touch-manipulation"
                  aria-label={t("fixedCosts.add")}
                />
              }
            >
              <Plus className="size-5" />
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("fixedCosts.newItem")}</DialogTitle>
              </DialogHeader>
              <form className="space-y-3" onSubmit={onCreate}>
                <div className="space-y-2">
                  <Label>{t("common.name")}</Label>
                  <Input
                    name="name"
                    required
                    placeholder={t("fixedCosts.namePlaceholder")}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>{t("common.amount")}</Label>
                    <CurrencyAmountInput
                      name="amount"
                      currency={formCurrency}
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
                  <Label>{t("fixedCosts.dueDayLabel")}</Label>
                  <Input
                    name="dueDay"
                    type="number"
                    min={1}
                    max={31}
                    required
                    placeholder="30"
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("fixedCosts.dueDayHint")}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>{t("common.notes")}</Label>
                  <Input name="notes" placeholder={t("common.optional")} />
                </div>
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
      </div>

      <button
        type="button"
        onClick={() => setShowSummary((v) => !v)}
        className="flex w-full items-center justify-between rounded-full border border-border bg-card px-4 py-3 text-sm text-foreground touch-manipulation"
      >
        <span className="inline-flex items-center gap-2 font-medium">
          <Eye className="size-4 text-muted-foreground" />
          {showSummary ? "Hide summary" : "Show summary"}
        </span>
        <ChevronDown
          className={cn(
            "size-4 text-muted-foreground transition-transform",
            showSummary && "rotate-180"
          )}
        />
      </button>

      {showSummary && activeTotal > 0 ? (
        <div className="finora-surface grid grid-cols-2 gap-3 p-4">
          <div>
            <p className="text-xs text-muted-foreground">
              {t("fixedCosts.totalActive")}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-money">
              {formatMoney(activeTotal, "IDR", intlLocale)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Belum dibayar</p>
            <p className="mt-1 text-lg font-semibold tabular-money text-warning">
              {formatMoney(unpaidTotal, "IDR", intlLocale)}
            </p>
          </div>
        </div>
      ) : null}

      <div
        className={cn(
          view === "calendar"
            ? "grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start"
            : "mx-auto max-w-2xl"
        )}
      >
        {view === "calendar" ? (
          <div className="overflow-hidden rounded-[1.75rem] border border-border bg-card p-4 shadow-sm md:p-5">
            <div className="mb-3 grid grid-cols-7 gap-1.5 md:gap-2">
              {weekdays.map((d, i) => (
                <div
                  key={`${d}-${i}`}
                  className="py-1 text-center text-xs font-medium text-muted-foreground md:text-sm"
                >
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5 md:gap-2">
              {grid.map((day, idx) => {
                if (day == null) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[4.25rem] md:min-h-[5.5rem]"
                    />
                  );
                }
                const dayBills = billsByDay.get(day) ?? [];
                const primary = dayBills[0]
                  ? resolveBillVisual(
                      dayBills[0].name,
                      day,
                      dayBills[0].notes
                    )
                  : null;
                const extra = Math.max(0, dayBills.length - 1);
                const selected = day === selectedDay;
                const isToday = day === now.getDate();

                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={cn(
                      "relative flex min-h-[4.25rem] flex-col items-center justify-start gap-1 rounded-2xl p-1.5 transition-colors md:min-h-[5.5rem] md:p-2",
                      selected
                        ? "bg-primary/15 ring-2 ring-primary"
                        : "hover:bg-muted/60",
                      isToday && !selected && "bg-muted/40"
                    )}
                  >
                    <span
                      className={cn(
                        "text-xs font-semibold tabular-nums leading-none md:text-sm",
                        selected ? "text-primary" : "text-muted-foreground"
                      )}
                    >
                      {day}
                    </span>
                    {primary ? (
                      <span className="relative mt-0.5">
                        <BrandMark visual={primary} size="sm" />
                        {extra > 0 ? (
                          <span className="absolute -bottom-1 -right-1 rounded-full bg-foreground px-1 text-[9px] font-bold leading-3 text-background md:text-[10px]">
                            +{extra}
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="space-y-3">
          {view === "calendar" ? (
            <div className="flex items-baseline justify-between px-1 text-sm text-muted-foreground md:text-base">
              <span className="font-medium text-foreground">
                {selectedLabel}
              </span>
              <span className="tabular-nums">
                {dayTotal > 0
                  ? amountLabel(dayTotal, "IDR", intlLocale)
                  : "—"}
              </span>
            </div>
          ) : null}

          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {t("fixedCosts.empty")}
            </p>
          ) : displayItems.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Tidak ada tagihan di tanggal ini.
            </p>
          ) : (
            <div className="flex flex-col gap-3 pt-1 md:gap-4">
              {displayItems.map((item, index) => renderBillCard(item, index))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
