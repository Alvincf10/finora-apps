"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/client-api";
import {
  resolveFixedReserveFunding,
  sumUnpaidFixedAmount,
} from "@/lib/financial/payday-fixed-funding";
import { computePaydayCashSummary } from "@/lib/financial/payday-allocation-math";
import { countsAgainstCashTotal } from "@/lib/financial/payday-leftover";
import { formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CurrencyAmountInput } from "@/components/currency-amount-input";
import { Progress } from "@/components/ui/progress";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Envelope = {
  key: string;
  label: string;
  amount: number;
  source: "AUTO" | "MANUAL";
  kind: string;
  linkedDebtId?: string;
  linkedAccountId?: string;
  linkedFixedCostId?: string;
  paid?: boolean;
  paymentTransactionId?: string;
};

type CycleTarget = "current" | "next";

type Allocation = {
  cycle: { start: string; end: string; paydayDay: number; label: string };
  target: CycleTarget;
  currentCycle: { start: string; end: string; label: string };
  nextCycle: { start: string; end: string; label: string };
  currency: Currency;
  salary: number;
  baseSalary: number;
  startingCash: number;
  suggestedStartingCash?: number;
  fixedReserveBalance?: number;
  fixedFunding?: {
    reserve: number;
    fixedTotal: number;
    fundedAmount: number;
    shortfall: number;
    fullyFunded: boolean;
  };
  totalIn: number;
  envelopes: Envelope[];
  allocated: number;
  remaining: number;
  obligationCash?: number;
  fundedCash?: number;
  cashShortfall?: number;
  remainingCash?: number;
  configured: boolean;
  existingId: string | null;
  existingStatus: string | null;
  goalAdvice?: {
    goalId: string;
    goalName: string;
    reason: string;
    suggestedAmount: number;
  } | null;
  completeness?: {
    ok: boolean;
    score: number;
    utilizationPct: number;
    issues: string[];
    missingLabels: string[];
  };
};

type StepId = "debts" | "fixed" | "buffer" | "fun" | "goals" | "other";

const STEP_KINDS: Record<StepId, string[]> = {
  debts: ["CC_STATEMENT", "DEBT"],
  fixed: ["FIXED"],
  buffer: ["CASH_BUFFER"],
  fun: ["CC_SPEND_CAP", "LIVING"],
  goals: ["GOALS"],
  other: ["OTHER"],
};

const STEP_ORDER: StepId[] = [
  "debts",
  "fixed",
  "goals",
  "buffer",
  "fun",
  "other",
];

const STEP_ACCENT: Record<StepId, string> = {
  debts: "border-l-amber-600 bg-amber-50/40 dark:bg-amber-950/20",
  fixed: "border-l-sky-600 bg-sky-50/40 dark:bg-sky-950/20",
  goals: "border-l-teal-600 bg-teal-50/40 dark:bg-teal-950/20",
  buffer: "border-l-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20",
  fun: "border-l-violet-600 bg-violet-50/40 dark:bg-violet-950/20",
  other: "border-l-muted-foreground/40",
};

const STEP_NUM: Record<StepId, number> = {
  debts: 1,
  fixed: 2,
  goals: 3,
  buffer: 4,
  fun: 5,
  other: 6,
};

function stepOf(kind: string): StepId {
  for (const id of STEP_ORDER) {
    if (STEP_KINDS[id].includes(kind)) return id;
  }
  return "other";
}

function kindLabel(kind: string) {
  switch (kind) {
    case "CC_STATEMENT":
      return "CC";
    case "DEBT":
      return "Utang";
    case "FIXED":
      return "Fixed";
    case "CASH_BUFFER":
      return "Dompet";
    case "CC_SPEND_CAP":
      return "Belanja CC";
    case "LIVING":
      return "Debit";
    case "GOALS":
      return "Goal";
    default:
      return kind;
  }
}

export default function PaydayAllocationPage() {
  const { t, intlLocale } = useI18n();
  const [data, setData] = useState<Allocation | null>(null);
  const [envelopes, setEnvelopes] = useState<Envelope[]>([]);
  const [salary, setSalary] = useState(0);
  const [startingCash, setStartingCash] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settlingKey, setSettlingKey] = useState<string | null>(null);
  const [confirmEnv, setConfirmEnv] = useState<Envelope | null>(null);
  const [settleAccountId, setSettleAccountId] = useState("");
  const [fundingAccounts, setFundingAccounts] = useState<
    Array<{
      _id: string;
      name: string;
      type: string;
      currency: Currency;
      currentBalance: number;
      isActive: boolean;
    }>
  >([]);
  const [openSteps, setOpenSteps] = useState<Record<string, boolean>>({
    debts: true,
    fixed: true,
    buffer: true,
    fun: true,
    goals: true,
    other: false,
  });
  const [fixedReserveBalance, setFixedReserveBalance] = useState(0);
  const [cycleTarget, setCycleTarget] = useState<CycleTarget | "auto">("auto");

  const load = useCallback(
    async (refresh = false, target: CycleTarget | "auto" = cycleTarget) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (refresh) params.set("refresh", "1");
        if (target !== "auto") params.set("target", target);
        else if (cycleTarget !== "auto") params.set("target", cycleTarget);
        const qs = params.toString();
        const [rec, accounts] = await Promise.all([
          api<Allocation>(`/api/payday-allocation${qs ? `?${qs}` : ""}`),
          api<
            Array<{
              _id: string;
              name: string;
              type: string;
              currency: Currency;
              currentBalance: number;
              isActive: boolean;
            }>
          >("/api/accounts"),
        ]);
        setData(rec);
        setCycleTarget(rec.target);
        setEnvelopes(rec.envelopes);
        setSalary(rec.salary);
        setStartingCash(rec.startingCash);
        const funding = accounts.filter(
          (a) =>
            a.isActive && ["BANK", "CASH", "E_WALLET"].includes(a.type)
        );
        setFundingAccounts(funding);
        setFixedReserveBalance(
          accounts
            .filter(
              (a) =>
                a.isActive &&
                a.type !== "CREDIT_CARD" &&
                /fixed/i.test(a.name)
            )
            .reduce((s, a) => s + (a.currentBalance ?? 0), 0)
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : t("paydayAllocation.loadFailed")
        );
      } finally {
        setLoading(false);
      }
    },
    [t, cycleTarget]
  );

  useEffect(() => {
    load(false, "auto").catch(() => undefined);
    // Initial load only — target switches call load explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currency = data?.currency ?? "IDR";
  const money = (n: number) => formatMoney(n, currency, intlLocale);
  const totalIn = salary + startingCash;
  const fixedFunding = useMemo(() => {
    const reserve =
      data?.fixedReserveBalance ??
      data?.fixedFunding?.reserve ??
      fixedReserveBalance;
    const unpaid = sumUnpaidFixedAmount(envelopes);
    return resolveFixedReserveFunding(reserve, unpaid);
  }, [
    data?.fixedFunding?.reserve,
    data?.fixedReserveBalance,
    envelopes,
    fixedReserveBalance,
  ]);
  const cashSummary = useMemo(
    () =>
      computePaydayCashSummary({
        totalIn,
        envelopes,
        fixedFunding,
      }),
    [envelopes, fixedFunding, totalIn]
  );
  const allocated = cashSummary.claimedCash;
  const fundedCash = cashSummary.fundedCash;
  const cashShortfall = cashSummary.cashShortfall;
  const paidAllocated = useMemo(
    () =>
      envelopes
        .filter(
          (e) =>
            countsAgainstCashTotal(e.kind) &&
            e.kind !== "FIXED" &&
            (e.paid || e.paymentTransactionId)
        )
        .reduce((s, e) => s + e.amount, 0),
    [envelopes]
  );
  // Legacy remaining may be negative when obligations exceed totalIn.
  const remaining = cashSummary.remaining;
  const underfunded = cashShortfall > 0;
  const usedPct =
    totalIn > 0
      ? Math.min(100, Math.round((fundedCash / totalIn) * 100))
      : 0;

  const steps = useMemo(() => {
    const grouped: Record<StepId, Envelope[]> = {
      debts: [],
      fixed: [],
      buffer: [],
      fun: [],
      goals: [],
      other: [],
    };
    for (const env of envelopes) {
      grouped[stepOf(env.kind)].push(env);
    }

    let running = totalIn;
    return STEP_ORDER.map((id) => {
      const items = grouped[id];
      const displayTotal = items.reduce((s, e) => s + e.amount, 0);
      // Fixed only spends salary/cash for the uncovered shortfall.
      const cashTotal =
        id === "fixed"
          ? fixedFunding.shortfall
          : items
              .filter((e) => countsAgainstCashTotal(e.kind))
              .reduce((s, e) => s + e.amount, 0);
      const before = running;
      running -= cashTotal;
      // Only lock when prior steps already used up all available cash.
      // Goals/buffer/fun stay open whenever there is cash entering the step.
      const locked =
        id !== "debts" &&
        id !== "fixed" &&
        id !== "goals" &&
        before <= 0;
      const share =
        totalIn > 0
          ? Math.min(100, Math.round((cashTotal / totalIn) * 100))
          : 0;
      return {
        id,
        items,
        total: displayTotal,
        cashTotal,
        before,
        after: running,
        locked,
        share,
      };
    }).filter((s) => s.id !== "other" || s.items.length > 0);
  }, [envelopes, fixedFunding.shortfall, totalIn]);

  function updateAmount(key: string, major: number) {
    const amount = toMinorUnits(major, currency);
    setEnvelopes((prev) =>
      prev.map((e) => (e.key === key ? { ...e, amount, source: "MANUAL" } : e))
    );
  }

  function isPayableEnvelope(env: Envelope) {
    return (
      env.kind === "DEBT" ||
      env.kind === "CC_STATEMENT" ||
      env.kind === "FIXED" ||
      env.kind === "GOALS"
    );
  }

  function requestSettle(env: Envelope) {
    if (!isPayableEnvelope(env)) {
      toast.message(t("paydayAllocation.settleOnlyDebt"));
      return;
    }
    if (env.paymentTransactionId || env.paid) {
      toast.message(t("paydayAllocation.settleAlready"));
      return;
    }
    if (env.kind === "CC_STATEMENT") {
      if (!env.linkedAccountId && !env.linkedDebtId) {
        toast.error(t("paydayAllocation.settleOnlyDebt"));
        return;
      }
    } else if (env.kind === "FIXED") {
      if (!env.linkedFixedCostId && !env.key.startsWith("fixed:")) {
        toast.error(t("paydayAllocation.settleOnlyDebt"));
        return;
      }
    } else if (env.kind === "GOALS") {
      const goalId = env.key.startsWith("goals:")
        ? env.key.slice("goals:".length)
        : "";
      if (!goalId) {
        toast.error(t("paydayAllocation.settleGoalMissing"));
        return;
      }
    } else if (!env.linkedDebtId) {
      toast.error(t("paydayAllocation.settleOnlyDebt"));
      return;
    }
    // FIXED → ATM Fixed cost; others → BCA / first bank-cash
    setSettleAccountId(
      env.kind === "FIXED"
        ? fundingAccounts.find((a) => /fixed/i.test(a.name))?._id ??
            fundingAccounts.find((a) => /bca/i.test(a.name))?._id ??
            fundingAccounts[0]?._id ??
            ""
        : fundingAccounts.find((a) => /bca/i.test(a.name))?._id ??
            fundingAccounts[0]?._id ??
            ""
    );
    setConfirmEnv(env);
  }

  async function settleEnvelope(env: Envelope) {
    if (!settleAccountId) {
      toast.error(t("paydayAllocation.settleNeedAccount"));
      return;
    }
    const account = fundingAccounts.find((a) => a._id === settleAccountId);
    // Hard stop client-side: pay envelope amount from account balance —
    // never treat payday claimed/allocated as available cash.
    const balance = account?.currentBalance ?? 0;
    if (balance < env.amount) {
      toast.error(
        t("paydayAllocation.settleInsufficientFunds", {
          balance: money(balance),
          amount: money(env.amount),
        })
      );
      return;
    }
    setSettlingKey(env.key);
    try {
      const result = await api<{
        fundingBalance?: number;
        fundingAccountId?: string;
      }>("/api/payday-allocation/settle", {
        method: "POST",
        body: JSON.stringify({
          envelopeKey: env.key,
          amount: env.amount,
          kind: env.kind,
          label: env.label,
          linkedDebtId: env.linkedDebtId,
          linkedAccountId: env.linkedAccountId,
          linkedFixedCostId: env.linkedFixedCostId,
          accountId: settleAccountId,
          salary,
          startingCash,
          envelopes,
          target: cycleTarget === "auto" ? undefined : cycleTarget,
        }),
      });
      setConfirmEnv(null);
      setSettleAccountId("");
      toast.success(
        t("paydayAllocation.settleDone", {
          account: account?.name ?? "account",
          balance: formatMoney(
            result.fundingBalance ?? account?.currentBalance ?? 0,
            currency,
            intlLocale
          ),
        })
      );
      await load(false, cycleTarget === "auto" ? "auto" : cycleTarget);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      setSettlingKey(null);
    }
  }

  function addEnvelope(kind: Envelope["kind"], label: string, key: string) {
    if (envelopes.some((e) => e.key === key)) return;
    setEnvelopes((prev) => [
      ...prev,
      {
        key,
        label,
        amount: Math.max(0, remaining),
        source: "MANUAL",
        kind,
      },
    ]);
  }

  function toggleStep(id: string) {
    setOpenSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function onSave() {
    setSaving(true);
    try {
      await api("/api/payday-allocation", {
        method: "POST",
        body: JSON.stringify({
          salary,
          startingCash,
          envelopes,
          status: "ACTIVE",
          target: cycleTarget === "auto" ? undefined : cycleTarget,
        }),
      });
      toast.success(t("paydayAllocation.saved"));
      await load(false, cycleTarget === "auto" ? "auto" : cycleTarget);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      setSaving(false);
    }
  }

  async function onReset() {
    setSaving(true);
    try {
      await api("/api/payday-allocation", {
        method: "POST",
        body: JSON.stringify({
          resetToSuggestion: true,
          target: cycleTarget === "auto" ? undefined : cycleTarget,
        }),
      });
      toast.success(t("paydayAllocation.resetDone"));
      await load(true, cycleTarget === "auto" ? "auto" : cycleTarget);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      setSaving(false);
    }
  }

  async function switchTarget(next: CycleTarget) {
    if (next === cycleTarget) return;
    setCycleTarget(next);
    await load(false, next);
  }

  function stepTitle(id: StepId) {
    switch (id) {
      case "debts":
        return t("paydayAllocation.stepDebts");
      case "fixed":
        return t("paydayAllocation.stepFixed");
      case "buffer":
        return t("paydayAllocation.stepBuffer");
      case "fun":
        return t("paydayAllocation.stepFun");
      case "goals":
        return t("paydayAllocation.stepGoals");
      default:
        return t("paydayAllocation.stepOther");
    }
  }

  function stepDesc(id: StepId) {
    switch (id) {
      case "debts":
        return t("paydayAllocation.stepDebtsDesc");
      case "fixed":
        return t("paydayAllocation.stepFixedDesc");
      case "buffer":
        return t("paydayAllocation.stepBufferDesc");
      case "fun":
        return t("paydayAllocation.stepFunDesc");
      case "goals":
        return t("paydayAllocation.stepGoalsDesc");
      default:
        return "";
    }
  }

  if (loading && !data) {
    return (
      <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-44 sm:pb-8">
      {/* Header */}
      <div className="space-y-3">
        {data ? (
          <p className="text-sm text-muted-foreground sm:hidden">
            {t("paydayAllocation.cycle", { label: data.cycle.label })}
            {data.existingStatus ? (
              <>
                {" · "}
                <span className="font-medium text-primary">
                  {data.existingStatus}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
        <div className="flex items-start justify-between gap-3">
          <div className="hidden min-w-0 sm:block">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
              {t("paydayAllocation.title")}
            </h1>
            {data ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("paydayAllocation.cycle", { label: data.cycle.label })}
                {data.existingStatus ? (
                  <>
                    {" · "}
                    <span className="font-medium text-primary">
                      {data.existingStatus}
                    </span>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="hidden gap-2 sm:flex">
            <Button
              variant="outline"
              size="sm"
              className="touch-manipulation rounded-full"
              disabled={saving}
              onClick={() => onReset()}
            >
              <RotateCcw className="size-3.5" />
              {t("paydayAllocation.reset")}
            </Button>
            <Button
              size="sm"
              className="touch-manipulation rounded-full"
              disabled={saving || envelopes.length === 0}
              onClick={() => onSave()}
            >
              <Save className="size-3.5" />
              {t("paydayAllocation.save")}
            </Button>
          </div>
        </div>

        {data ? (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={cycleTarget === "current" ? "default" : "outline"}
                className="touch-manipulation rounded-full"
                disabled={loading || saving}
                onClick={() => void switchTarget("current")}
              >
                {t("paydayAllocation.targetCurrent")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={cycleTarget === "next" ? "default" : "outline"}
                className="touch-manipulation rounded-full"
                disabled={loading || saving}
                onClick={() => void switchTarget("next")}
              >
                {t("paydayAllocation.targetNext")}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {cycleTarget === "next"
                ? t("paydayAllocation.targetNextHint", {
                    label: data.nextCycle.label,
                  })
                : t("paydayAllocation.targetCurrentHint", {
                    label: data.currentCycle.label,
                  })}
            </p>
            {data.completeness && !data.completeness.ok ? (
              <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                <p className="font-medium text-destructive">
                  {t("paydayAllocation.completenessWarn", {
                    score: data.completeness.score,
                  })}
                </p>
                {data.completeness.issues[0] ? (
                  <p className="mt-1 text-muted-foreground text-xs">
                    {data.completeness.issues[0]}
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    render={<Link href="/debts/crush" />}
                  >
                    {t("paydayAllocation.openCrushPlan")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={saving}
                    onClick={() => onReset()}
                  >
                    {t("paydayAllocation.reset")}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <p className="text-sm text-muted-foreground">
          {t("paydayAllocation.waterfallSubtitle")}
        </p>
      </div>

      {!data?.configured ? (
        <Card>
          <CardContent className="space-y-3 py-6">
            <p className="text-sm">{t("paydayAllocation.notConfigured")}</p>
            <Button render={<Link href="/settings" />}>
              {t("nav.settings")}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Hero status */}
      <Card
        className={cn(
          "overflow-hidden border-0 shadow-none max-md:rounded-[1.75rem]",
          underfunded
            ? "bg-gradient-to-br from-red-50 to-orange-50 dark:from-red-950/40 dark:to-orange-950/20"
            : remaining === 0
              ? "mobile-hero"
              : "mobile-hero"
        )}
      >
        <CardContent className="space-y-4 p-5 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium tracking-wide text-on-surface-variant uppercase">
                {t("paydayAllocation.totalIn")}
              </p>
              <p className="font-heading mt-0.5 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
                {money(totalIn)}
              </p>
            </div>
            <Badge
              variant={underfunded ? "destructive" : "secondary"}
              className="shrink-0 text-xs"
            >
              {underfunded
                ? t("paydayAllocation.overAllocated")
                : remaining === 0
                  ? "Pass · 0 sisa"
                  : t("paydayAllocation.remaining")}
            </Badge>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>
                {t("paydayAllocation.allocated")}: {money(allocated)}
                {underfunded
                  ? ` · funded ${money(fundedCash)}`
                  : ""}
              </span>
              <span
                className={cn(
                  "font-mono font-medium",
                  underfunded
                    ? "text-red-700 dark:text-red-400"
                    : "text-emerald-800 dark:text-emerald-300"
                )}
              >
                {underfunded
                  ? `−${money(cashShortfall)}`
                  : money(remaining)}
              </span>
            </div>
            <Progress value={Math.min(usedPct, 100)} />
            <p className="text-[11px] text-muted-foreground">
              {underfunded
                ? `Shortfall ${money(cashShortfall)} · funded ${money(fundedCash)} / ${money(totalIn)}`
                : `${usedPct}% terpakai`}
              {paidAllocated > 0
                ? ` · ${t("paydayAllocation.allocatedPaidHint", {
                    amount: money(paidAllocated),
                  })}`
                : ""}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Inputs: salary + cash */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="max-md:mobile-tile-mint">
          <CardHeader className="space-y-1 p-4 pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Wallet className="size-3.5" />
              {t("paydayAllocation.salary")}
            </CardDescription>
            <CardTitle className="font-mono text-xl tabular-nums">
              {money(salary)}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-4 pt-0">
            <CurrencyAmountInput
              currency={currency}
              value={fromMinorUnits(salary, currency)}
              onValueChange={(v) =>
                setSalary(toMinorUnits(Number(v) || 0, currency))
              }
            />
            <p className="text-[11px] text-muted-foreground">
              {t("paydayAllocation.salaryHint")}
            </p>
            {data?.baseSalary != null && data.baseSalary > 0 ? (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span>
                  {t("paydayAllocation.baseSalary", {
                    amount: money(data.baseSalary),
                  })}
                </span>
                {salary !== data.baseSalary ? (
                  <button
                    type="button"
                    className="font-medium text-primary underline-offset-2 hover:underline"
                    onClick={() => setSalary(data.baseSalary)}
                  >
                    {t("paydayAllocation.useBaseSalary")}
                  </button>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="max-md:mobile-tile-sky">
          <CardHeader className="space-y-1 p-4 pb-2">
            <CardDescription>{t("paydayAllocation.startingCash")}</CardDescription>
            <CardTitle className="font-mono text-xl tabular-nums">
              {money(startingCash)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <CurrencyAmountInput
              currency={currency}
              value={fromMinorUnits(startingCash, currency)}
              onValueChange={(v) =>
                setStartingCash(toMinorUnits(Number(v) || 0, currency))
              }
            />
          </CardContent>
        </Card>
      </div>

      {/* Waterfall */}
      <div className="space-y-2">
        <h2 className="font-heading text-lg font-semibold">
          {t("paydayAllocation.waterfallTitle")}
        </h2>
      </div>

      {envelopes.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("paydayAllocation.empty")}
          </CardContent>
        </Card>
      ) : (
        <div className="relative space-y-3">
          {steps.map((step, idx) => {
            const open = openSteps[step.id] !== false;
            const paidCount = step.items.filter((i) => i.paid).length;
            return (
              <div key={step.id} className="relative">
                {idx < steps.length - 1 ? (
                  <div
                    aria-hidden
                    className="absolute top-12 bottom-[-12px] left-[1.15rem] w-px bg-border sm:left-[1.35rem]"
                  />
                ) : null}

                <Card
                  className={cn(
                    "relative border-l-4 shadow-sm transition-opacity max-md:rounded-[1.35rem] max-md:shadow-none",
                    STEP_ACCENT[step.id],
                    step.locked && "opacity-60"
                  )}
                >
                  <button
                    type="button"
                    className="flex w-full items-start gap-3 p-3 text-left touch-manipulation sm:p-4"
                    onClick={() => toggleStep(step.id)}
                  >
                    <span
                      className={cn(
                        "relative z-10 mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold sm:size-9 sm:text-sm",
                        step.locked
                          ? "bg-muted text-muted-foreground"
                          : step.after < 0
                            ? "bg-red-600 text-white"
                            : paidCount === step.items.length &&
                                step.items.length > 0
                              ? "bg-emerald-600 text-white"
                              : "bg-foreground text-background"
                      )}
                    >
                      {step.locked ? (
                        <Lock className="size-3.5" />
                      ) : paidCount === step.items.length &&
                        step.items.length > 0 ? (
                        <Check className="size-4" />
                      ) : (
                        STEP_NUM[step.id]
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold sm:text-base">
                            {stepTitle(step.id)}
                          </p>
                          <p className="mt-0.5 line-clamp-3 text-xs text-muted-foreground">
                            {stepDesc(step.id)}
                          </p>
                          {step.id === "fixed" &&
                          (fixedFunding.reserve > 0 ||
                            fixedFunding.fixedTotal > 0) ? (
                            <p
                              className={cn(
                                "mt-1 text-[11px]",
                                fixedFunding.shortfall === 0
                                  ? "text-violet-700 dark:text-violet-300"
                                  : "text-amber-700 dark:text-amber-300"
                              )}
                            >
                              {fixedFunding.fixedTotal <= 0
                                ? t("paydayAllocation.stepFixedReserveHint", {
                                    amount: money(fixedFunding.reserve),
                                  })
                                : fixedFunding.shortfall === 0
                                  ? t("paydayAllocation.stepFixedFunded", {
                                      funded: money(fixedFunding.fundedAmount),
                                    })
                                  : t("paydayAllocation.stepFixedShortfall", {
                                      reserve: money(fixedFunding.reserve),
                                      shortfall: money(fixedFunding.shortfall),
                                    })}
                            </p>
                          ) : null}
                          {step.id === "goals" && data?.goalAdvice ? (
                            <p className="mt-1 text-[11px] text-teal-800 dark:text-teal-300">
                              <span className="font-medium">
                                {t("paydayAllocation.goalAdviceTitle")}:{" "}
                                {data.goalAdvice.goalName}.{" "}
                              </span>
                              {t("paydayAllocation.goalAdviceBody", {
                                reason: data.goalAdvice.reason,
                                amount: money(data.goalAdvice.suggestedAmount),
                              })}
                            </p>
                          ) : null}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-mono text-sm font-semibold tabular-nums sm:text-base">
                            {money(step.total)}
                          </p>
                          <p className="text-[10px] text-muted-foreground sm:text-xs">
                            {step.share}% · sisa {money(step.after)}
                          </p>
                        </div>
                      </div>
                      {step.total > 0 ? (
                        <div className="mt-2">
                          <Progress value={step.share} />
                        </div>
                      ) : null}
                    </div>

                    <ChevronDown
                      className={cn(
                        "mt-1 size-4 shrink-0 text-muted-foreground transition-transform",
                        open && "rotate-180"
                      )}
                    />
                  </button>

                  {open ? (
                    <CardContent className="space-y-2 border-t bg-background/60 px-3 pt-3 pb-3 sm:px-4">
                      {step.locked ? (
                        <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                          {t("paydayAllocation.stepLocked")}
                        </p>
                      ) : null}

                      {step.items.length === 0 ? (
                        <p className="px-1 py-2 text-xs text-muted-foreground">
                          {t("paydayAllocation.stepEmpty")}
                        </p>
                      ) : (
                        step.items.map((env) => (
                          <div
                            key={env.key}
                            className={cn(
                              "rounded-xl border bg-card p-3",
                              env.paid && "border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20"
                            )}
                          >
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">
                                  {env.label}
                                </p>
                                <div className="mt-1 flex flex-wrap gap-1">
                                  <Badge variant="outline" className="h-5 text-[10px]">
                                    {kindLabel(env.kind)}
                                  </Badge>
                                  {env.paid ? (
                                    <Badge
                                      variant="secondary"
                                      className="h-5 text-[10px]"
                                    >
                                      {t("paydayAllocation.paid")}
                                    </Badge>
                                  ) : null}
                                </div>
                              </div>
                              {isPayableEnvelope(env) ? (
                                <Button
                                  type="button"
                                  variant={env.paid ? "secondary" : "default"}
                                  size="sm"
                                  className="h-8 shrink-0 touch-manipulation gap-1 px-2.5 text-xs"
                                  disabled={
                                    step.locked ||
                                    settlingKey === env.key ||
                                    Boolean(env.paid || env.paymentTransactionId)
                                  }
                                  onClick={() => requestSettle(env)}
                                >
                                  <Check className="size-3.5" />
                                  {env.paid || env.paymentTransactionId
                                    ? t("paydayAllocation.paid")
                                    : env.kind === "GOALS"
                                      ? t("paydayAllocation.settleGoalPay")
                                      : t("paydayAllocation.settlePay")}
                                </Button>
                              ) : null}
                            </div>
                            <CurrencyAmountInput
                              currency={currency}
                              value={fromMinorUnits(env.amount, currency)}
                              onValueChange={(v) =>
                                updateAmount(env.key, Number(v) || 0)
                              }
                              disabled={step.locked}
                            />
                          </div>
                        ))
                      )}

                      {!step.locked &&
                      step.id === "buffer" &&
                      step.items.length === 0 ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full touch-manipulation"
                          onClick={() =>
                            addEnvelope(
                              "CASH_BUFFER",
                              "Uang fisik dompet (toko kecil / non-QRIS)",
                              "cash_buffer"
                            )
                          }
                        >
                          <Plus className="size-3.5" />
                          {t("paydayAllocation.addBuffer")}
                        </Button>
                      ) : null}

                      {!step.locked && step.id === "fun" ? (
                        <div className="flex flex-col gap-2">
                          {!step.items.some((e) => e.kind === "LIVING") ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full touch-manipulation"
                              onClick={() =>
                                addEnvelope(
                                  "LIVING",
                                  "Belanja debit / QRIS",
                                  "living"
                                )
                              }
                            >
                              <Plus className="size-3.5" />
                              {t("paydayAllocation.addFun")}
                            </Button>
                          ) : null}
                          {!step.items.some(
                            (e) => e.kind === "CC_SPEND_CAP"
                          ) ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full touch-manipulation"
                              onClick={() =>
                                addEnvelope(
                                  "CC_SPEND_CAP",
                                  "Plafon belanja CC (seperti debit)",
                                  "cc_spend_cap"
                                )
                              }
                            >
                              <Plus className="size-3.5" />
                              {t("paydayAllocation.addCcCap")}
                            </Button>
                          ) : null}
                        </div>
                      ) : null}

                      {!step.locked && step.id === "goals" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full touch-manipulation"
                          disabled={remaining <= 0}
                          onClick={() =>
                            addEnvelope("GOALS", "Goals / tabungan", "goals")
                          }
                        >
                          <Plus className="size-3.5" />
                          {t("paydayAllocation.addGoal")}
                        </Button>
                      ) : null}
                    </CardContent>
                  ) : null}
                </Card>
              </div>
            );
          })}
        </div>
      )}

      {/* Mobile sticky actions — above soft bottom tab bar */}
      <div className="fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 px-3 sm:hidden">
        <div className="mx-auto flex max-w-3xl gap-2 rounded-[1.35rem] bg-surface-container-lowest/95 p-2 shadow-[0_8px_28px_color-mix(in_oklch,var(--foreground)_10%,transparent)] ring-1 ring-black/[0.04] backdrop-blur-xl dark:bg-surface-container/95 dark:ring-white/10">
          <Button
            variant="outline"
            className="h-11 flex-1 touch-manipulation"
            disabled={saving}
            onClick={() => onReset()}
          >
            <RotateCcw className="size-4" />
            Reset
          </Button>
          <Button
            className="h-11 flex-[1.4] touch-manipulation"
            disabled={saving || envelopes.length === 0}
            onClick={() => onSave()}
          >
            <Save className="size-4" />
            {t("paydayAllocation.save")}
          </Button>
        </div>
      </div>

      <Dialog
        open={confirmEnv != null}
        onOpenChange={(open) => {
          if (!open && settlingKey == null) {
            setConfirmEnv(null);
            setSettleAccountId("");
          }
        }}
      >
        <DialogContent showCloseButton={settlingKey == null}>
          <DialogHeader>
            <DialogTitle>
              {confirmEnv?.kind === "GOALS"
                ? t("paydayAllocation.settleGoalConfirmTitle")
                : t("paydayAllocation.settleConfirmTitle")}
            </DialogTitle>
            <DialogDescription>
              {confirmEnv ? (
                <>
                  <span className="font-medium text-foreground">
                    {confirmEnv.label}
                  </span>
                  {" · "}
                  <span className="font-mono tabular-nums">
                    {money(confirmEnv.amount)}
                  </span>
                  <br />
                  {confirmEnv.kind === "GOALS"
                    ? t("paydayAllocation.settleGoalConfirm")
                    : t("paydayAllocation.settleConfirm")}
                </>
              ) : (
                t("paydayAllocation.settleConfirm")
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium">
              {t("paydayAllocation.settleSelectAccount")}
            </label>
            <select
              value={settleAccountId}
              onChange={(e) => setSettleAccountId(e.target.value)}
              disabled={settlingKey != null}
              className="flex h-9 w-full rounded-md border px-3 text-sm"
              required
            >
              <option value="" disabled>
                {t("paydayAllocation.settleSelectAccountPlaceholder")}
              </option>
              {fundingAccounts
                .filter((a) => a.currency === currency)
                .map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name} ·{" "}
                    {formatMoney(a.currentBalance, a.currency, intlLocale)}
                  </option>
                ))}
            </select>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="touch-manipulation"
              disabled={settlingKey != null}
              onClick={() => {
                setConfirmEnv(null);
                setSettleAccountId("");
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              className="touch-manipulation"
              disabled={
                confirmEnv == null ||
                settlingKey != null ||
                !settleAccountId
              }
              onClick={() => {
                if (confirmEnv) {
                  settleEnvelope(confirmEnv).catch(() => undefined);
                }
              }}
            >
              <Check className="size-3.5" />
              {settlingKey != null
                ? t("common.saving")
                : t("paydayAllocation.settleConfirmAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
