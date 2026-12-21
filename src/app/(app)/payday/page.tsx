"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { api, peekApiCache } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  resolveFixedReserveFunding,
  sumUnpaidFixedAmount,
} from "@/lib/financial/payday-fixed-funding";
import { computePaydayCashSummary } from "@/lib/financial/payday-allocation-math";
import { countsAgainstCashTotal } from "@/lib/financial/payday-leftover";
import { formatMoney, toMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import {
  AllocationEditor,
  AllocationSummary,
  canActivateAllocation,
  daysBetween,
  daysLeftUntil,
  defaultWaterfallOpenState,
  diffEnvelopes,
  ExecutionSummary,
  formatPaydayDate,
  PaydayFinancialSummary,
  PaydayHeader,
  PaydayMobileActionBar,
  PaydayMobileOverview,
  PaydayPeriodSummary,
  PaydayReview,
  PaydaySetup,
  PaymentConfirmation,
  ResetPreviewDialog,
  resolveAllocationStatus,
  STEP_ORDER,
  stepOf,
  useIsMobile,
  WaterfallContainer,
  WaterfallGroup,
  type CycleTarget,
  type EnvelopeDiffRow,
  type FundingAccount,
  type PaydayAllocationData,
  type PaydayEnvelope,
  type WaterfallStep,
  type WaterfallStepId,
} from "@/components/financial/payday";

export default function PaydayAllocationPage() {
  const { t, intlLocale } = useI18n();
  const [paydayBoot] = useState(() =>
    peekApiCache<PaydayAllocationData>("/api/payday-allocation")
  );
  const [data, setData] = useState<PaydayAllocationData | null>(
    () => paydayBoot ?? null
  );
  const [envelopes, setEnvelopes] = useState<PaydayEnvelope[]>(
    () => paydayBoot?.envelopes ?? []
  );
  const [salary, setSalary] = useState(() => paydayBoot?.salary ?? 0);
  const [startingCash, setStartingCash] = useState(
    () => paydayBoot?.startingCash ?? 0
  );
  const [loading, setLoading] = useState(() => !paydayBoot);
  const { pending: saving, begin: beginSave, end: endSave } = useSubmitLock();
  const { begin: beginSettle, end: endSettle } = useSubmitLock();
  const { begin: beginReset, end: endReset } = useSubmitLock();
  const [settlingKey, setSettlingKey] = useState<string | null>(null);
  const [confirmEnv, setConfirmEnv] = useState<PaydayEnvelope | null>(null);
  const [editEnv, setEditEnv] = useState<PaydayEnvelope | null>(null);
  const [settleAccountId, setSettleAccountId] = useState("");
  const [fundingAccounts, setFundingAccounts] = useState<FundingAccount[]>(() =>
    (peekApiCache<FundingAccount[]>("/api/accounts") ?? []).filter(
      (a) => a.isActive && ["BANK", "CASH", "E_WALLET"].includes(a.type)
    )
  );
  const isMobile = useIsMobile();
  const [openSteps, setOpenSteps] = useState<Record<string, boolean>>(() =>
    defaultWaterfallOpenState(false)
  );
  const [fixedReserveBalance, setFixedReserveBalance] = useState(() =>
    (peekApiCache<FundingAccount[]>("/api/accounts") ?? [])
      .filter(
        (a) =>
          a.isActive && a.type !== "CREDIT_CARD" && /fixed/i.test(a.name)
      )
      .reduce((sum, a) => sum + (a.currentBalance ?? 0), 0)
  );
  const [cycleTarget, setCycleTarget] = useState<CycleTarget | "auto">("auto");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetConfirming, setResetConfirming] = useState(false);
  const [resetDiff, setResetDiff] = useState<EnvelopeDiffRow[]>([]);
  const [accordionSynced, setAccordionSynced] = useState(false);

  useEffect(() => {
    if (accordionSynced) return;
    setOpenSteps(defaultWaterfallOpenState(isMobile));
    setAccordionSynced(true);
  }, [isMobile, accordionSynced]);

  const load = useCallback(
    async (refresh = false, target: CycleTarget | "auto" = cycleTarget) => {
      if (!peekApiCache("/api/payday-allocation")) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (refresh) params.set("refresh", "1");
        if (target !== "auto") params.set("target", target);
        else if (cycleTarget !== "auto") params.set("target", cycleTarget);
        const qs = params.toString();
        const [rec, accounts] = await Promise.all([
          api<PaydayAllocationData>(
            `/api/payday-allocation${qs ? `?${qs}` : ""}`
          ),
          api<FundingAccount[]>("/api/accounts"),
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
  const remaining = cashSummary.remaining;
  const underfunded = cashShortfall > 0;
  const usedPct =
    totalIn > 0
      ? Math.min(100, Math.round((fundedCash / totalIn) * 100))
      : 0;

  const allocationStatus = resolveAllocationStatus({
    cashShortfall,
    remaining,
  });

  const steps = useMemo(() => {
    const grouped: Record<WaterfallStepId, PaydayEnvelope[]> = {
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
      const cashTotal =
        id === "fixed"
          ? fixedFunding.shortfall
          : items
              .filter((e) => countsAgainstCashTotal(e.kind))
              .reduce((s, e) => s + e.amount, 0);
      const before = running;
      running -= cashTotal;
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
      } satisfies WaterfallStep;
    }).filter((s) => s.id !== "other" || s.items.length > 0);
  }, [envelopes, fixedFunding.shortfall, totalIn]);

  const payablePlanned = useMemo(
    () =>
      envelopes
        .filter((e) =>
          ["DEBT", "CC_STATEMENT", "FIXED", "GOALS"].includes(e.kind)
        )
        .reduce((s, e) => s + e.amount, 0),
    [envelopes]
  );
  const payableExecuted = useMemo(
    () =>
      envelopes
        .filter(
          (e) =>
            ["DEBT", "CC_STATEMENT", "FIXED", "GOALS"].includes(e.kind) &&
            (e.paid || e.paymentTransactionId)
        )
        .reduce((s, e) => s + e.amount, 0),
    [envelopes]
  );

  function updateAmount(key: string, major: number) {
    const amount = toMinorUnits(major, currency);
    setEnvelopes((prev) =>
      prev.map((e) => (e.key === key ? { ...e, amount, source: "MANUAL" } : e))
    );
  }

  function requestSettle(env: PaydayEnvelope) {
    if (
      !(
        env.kind === "DEBT" ||
        env.kind === "CC_STATEMENT" ||
        env.kind === "FIXED" ||
        env.kind === "GOALS"
      )
    ) {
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

  async function settleEnvelope(env: PaydayEnvelope) {
    if (settlingKey) return;
    if (!settleAccountId) {
      toast.error(t("paydayAllocation.settleNeedAccount"));
      return;
    }
    const account = fundingAccounts.find((a) => a._id === settleAccountId);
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
    if (!beginSettle()) return;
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
      endSettle();
    }
  }

  function addEnvelope(kind: PaydayEnvelope["kind"], label: string, key: string) {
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
    if (saving) return;
    if (!canActivateAllocation(cashShortfall)) {
      toast.error(
        t("paydayAllocation.saveBlockedShortfall", {
          amount: money(cashShortfall),
        })
      );
      return;
    }
    if (!beginSave()) return;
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
      endSave();
    }
  }

  async function openResetPreview() {
    setResetOpen(true);
    setResetLoading(true);
    setResetDiff([]);
    try {
      const params = new URLSearchParams({ refresh: "1" });
      if (cycleTarget !== "auto") params.set("target", cycleTarget);
      const suggestion = await api<PaydayAllocationData>(
        `/api/payday-allocation?${params.toString()}`
      );
      setResetDiff(diffEnvelopes(envelopes, suggestion.envelopes));
    } catch (error) {
      setResetOpen(false);
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      setResetLoading(false);
    }
  }

  async function confirmReset() {
    if (resetConfirming) return;
    if (!beginReset()) return;
    setResetConfirming(true);
    try {
      await api("/api/payday-allocation", {
        method: "POST",
        body: JSON.stringify({
          resetToSuggestion: true,
          target: cycleTarget === "auto" ? undefined : cycleTarget,
        }),
      });
      setResetOpen(false);
      toast.success(t("paydayAllocation.resetDone"));
      await load(true, cycleTarget === "auto" ? "auto" : cycleTarget);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      setResetConfirming(false);
      endReset();
    }
  }

  async function switchTarget(next: CycleTarget) {
    if (next === cycleTarget) return;
    setCycleTarget(next);
    await load(false, next);
  }

  function stepTitle(id: WaterfallStepId) {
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

  function stepDesc(id: WaterfallStepId) {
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

  function addActionsFor(step: WaterfallStep) {
    if (step.locked) return undefined;
    if (step.id === "buffer" && step.items.length === 0) {
      return [
        {
          key: "add-buffer",
          label: t("paydayAllocation.addBuffer"),
          onClick: () =>
            addEnvelope(
              "CASH_BUFFER",
              "Uang fisik dompet (toko kecil / non-QRIS)",
              "cash_buffer"
            ),
        },
      ];
    }
    if (step.id === "fun") {
      const actions = [];
      if (!step.items.some((e) => e.kind === "LIVING")) {
        actions.push({
          key: "add-living",
          label: t("paydayAllocation.addFun"),
          onClick: () =>
            addEnvelope("LIVING", "Belanja debit / QRIS", "living"),
        });
      }
      if (!step.items.some((e) => e.kind === "CC_SPEND_CAP")) {
        actions.push({
          key: "add-cc-cap",
          label: t("paydayAllocation.addCcCap"),
          onClick: () =>
            addEnvelope(
              "CC_SPEND_CAP",
              "Plafon belanja CC (seperti debit)",
              "cc_spend_cap"
            ),
        });
      }
      return actions.length > 0 ? actions : undefined;
    }
    if (step.id === "goals") {
      return [
        {
          key: "add-goals",
          label: t("paydayAllocation.addGoal"),
          onClick: () => addEnvelope("GOALS", "Goals / tabungan", "goals"),
          disabled: remaining <= 0,
        },
      ];
    }
    return undefined;
  }

  if (loading && !data) {
    return (
      <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
    );
  }

  const periodDays = data
    ? daysBetween(data.cycle.start, data.cycle.end)
    : 0;
  const daysLeft = data ? daysLeftUntil(data.cycle.end) : 0;
  const nextPaydayIso = data?.nextCycle.start ?? data?.cycle.start ?? "";

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-44 sm:pb-8">
      <PaydayHeader
        data={data}
        cycleTarget={cycleTarget}
        saving={saving}
        loading={loading}
        canSave={envelopes.length > 0}
        title={t("paydayAllocation.title")}
        description={t("paydayAllocation.subtitle")}
        cycleLabel={(label) => t("paydayAllocation.cycle", { label })}
        resetLabel={t("paydayAllocation.reset")}
        saveLabel={t("paydayAllocation.save")}
        targetCurrentLabel={t("paydayAllocation.targetCurrent")}
        targetNextLabel={t("paydayAllocation.targetNext")}
        targetCurrentHint={
          data
            ? t("paydayAllocation.targetCurrentHint", {
                label: data.currentCycle.label,
              })
            : ""
        }
        targetNextHint={
          data
            ? t("paydayAllocation.targetNextHint", {
                label: data.nextCycle.label,
              })
            : ""
        }
        completenessWarn={
          data?.completeness && !data.completeness.ok
            ? t("paydayAllocation.completenessWarn", {
                score: data.completeness.score,
              })
            : undefined
        }
        completenessIssue={data?.completeness?.issues[0]}
        openCrushLabel={t("paydayAllocation.openCrushPlan")}
        onReset={() => void openResetPreview()}
        onSave={() => void onSave()}
        onSwitchTarget={(next) => void switchTarget(next)}
      />

      {!data?.configured ? (
        <div className="finora-surface space-y-3 p-6">
          <p className="text-sm">{t("paydayAllocation.notConfigured")}</p>
          <Button render={<Link href="/settings" />}>
            {t("nav.settings")}
          </Button>
        </div>
      ) : null}

      {data ? (
        <>
          <PaydaySetup
            currency={currency as Currency}
            paydayDay={data.cycle.paydayDay}
            salary={salary}
            startingCash={startingCash}
            baseSalary={data.baseSalary}
            money={money}
            setupTitle={t("paydayAllocation.setupTitle")}
            salaryLabel={t("paydayAllocation.salary")}
            salaryHint={t("paydayAllocation.salaryHint")}
            startingCashLabel={t("paydayAllocation.startingCash")}
            paydayDayLabel={t("paydayAllocation.paydayDay")}
            paydayDayHint={t("paydayAllocation.paydayDayHint")}
            editPaydayLabel={t("paydayAllocation.editPayday")}
            baseSalaryLabel={
              data.baseSalary > 0
                ? t("paydayAllocation.baseSalary", {
                    amount: money(data.baseSalary),
                  })
                : undefined
            }
            useBaseSalaryLabel={t("paydayAllocation.useBaseSalary")}
            onSalaryChange={setSalary}
            onStartingCashChange={setStartingCash}
            onUseBaseSalary={() => setSalary(data.baseSalary)}
          />

          <PaydayMobileOverview
            cycleLabel={data.cycle.label}
            nextPayday={formatPaydayDate(nextPaydayIso, intlLocale)}
            totalAvailable={money(totalIn)}
            totalAllocated={money(allocated)}
            remainingOrShortfall={
              underfunded ? money(cashShortfall) : money(remaining)
            }
            status={allocationStatus}
            isShortfall={underfunded}
            labels={{
              nextPayday: t("paydayAllocation.nextPayday"),
              available: t("paydayAllocation.totalIn"),
              allocated: t("paydayAllocation.allocated"),
              remaining: t("paydayAllocation.remaining"),
              shortfall: t("paydayAllocation.insufficientFunds"),
            }}
          />

          <div className="hidden space-y-5 sm:block">
            <PaydayPeriodSummary
              metrics={[
                {
                  label: t("paydayAllocation.nextPayday"),
                  value: formatPaydayDate(nextPaydayIso, intlLocale),
                },
                {
                  label: t("paydayAllocation.currentPeriod"),
                  value: data.cycle.label,
                  hint: t("paydayAllocation.periodDays", { count: periodDays }),
                },
                {
                  label: t("paydayAllocation.daysLeft"),
                  value: t("paydayAllocation.daysLeftValue", {
                    count: daysLeft,
                  }),
                },
              ]}
            />
          </div>
        </>
      ) : null}

      <div className="hidden sm:block">
        <PaydayFinancialSummary
          totalIn={totalIn}
          allocated={allocated}
          fundedCash={fundedCash}
          remaining={remaining}
          cashShortfall={cashShortfall}
          paidAllocated={paidAllocated}
          usedPct={usedPct}
          status={allocationStatus}
          money={money}
          labels={{
            totalIn: t("paydayAllocation.totalIn"),
            allocated: t("paydayAllocation.allocated"),
            remaining: t("paydayAllocation.remaining"),
            overAllocated: t("paydayAllocation.overAllocated"),
            fullyAllocated: t("paydayAllocation.fullyAllocated"),
            underAllocated: t("paydayAllocation.underAllocated"),
            insufficientFunds: t("paydayAllocation.insufficientFunds"),
            paidHint: (amount) =>
              t("paydayAllocation.allocatedPaidHint", { amount }),
          }}
        />
      </div>

      {steps.length > 0 ? (
        <AllocationSummary
          title={t("paydayAllocation.allocationSummary")}
          steps={steps}
          totalBasis={totalIn}
          money={money}
          stepTitle={stepTitle}
        />
      ) : null}

      <WaterfallContainer
        title={t("paydayAllocation.waterfallTitle")}
        empty={envelopes.length === 0}
        emptyLabel={t("paydayAllocation.empty")}
        steps={steps}
        renderStep={(step) => {
          const fixedHint =
            step.id === "fixed" &&
            (fixedFunding.reserve > 0 || fixedFunding.fixedTotal > 0) ? (
              <p
                className={
                  fixedFunding.shortfall === 0
                    ? "mt-1 text-[11px] text-violet-700 dark:text-violet-300"
                    : "mt-1 text-[11px] text-amber-700 dark:text-amber-300"
                }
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
            ) : null;

          const goalHint =
            step.id === "goals" && data?.goalAdvice ? (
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
            ) : null;

          return (
            <WaterfallGroup
              step={step}
              open={openSteps[step.id] !== false}
              settlingKey={settlingKey}
              money={money}
              title={stepTitle(step.id)}
              description={stepDesc(step.id)}
              lockedLabel={t("paydayAllocation.stepLocked")}
              emptyLabel={t("paydayAllocation.stepEmpty")}
              paidLabel={t("paydayAllocation.paid")}
              editLabel={t("paydayAllocation.edit")}
              settlePayLabel={t("paydayAllocation.settlePay")}
              settleGoalPayLabel={t("paydayAllocation.settleGoalPay")}
              remainingHint={t("paydayAllocation.remaining")}
              footerHint={
                <>
                  {fixedHint}
                  {goalHint}
                </>
              }
              addActions={addActionsFor(step)}
              onToggle={() => toggleStep(step.id)}
              onRequestEdit={setEditEnv}
              onRequestSettle={requestSettle}
            />
          );
        }}
      />

      {payablePlanned > 0 ? (
        <ExecutionSummary
          title={t("paydayAllocation.executionSummary")}
          planned={payablePlanned}
          executed={payableExecuted}
          remaining={Math.max(0, payablePlanned - payableExecuted)}
          money={money}
          plannedLabel={t("paydayAllocation.executionPlanned")}
          executedLabel={t("paydayAllocation.executionPaid")}
          remainingLabel={t("paydayAllocation.executionRemaining")}
        />
      ) : null}

      <PaydayReview
        envelopes={envelopes}
        totalIn={totalIn}
        remainingCash={remaining}
        money={money}
        labels={{
          title: t("paydayAllocation.reviewTitle"),
          description: t("paydayAllocation.reviewDesc"),
          planned: t("paydayAllocation.reviewPlanned"),
          actual: t("paydayAllocation.reviewActual"),
          variance: t("paydayAllocation.reviewVariance"),
          unpaid: t("paydayAllocation.reviewUnpaid"),
          savings: t("paydayAllocation.reviewSavings"),
          remainingCash: t("paydayAllocation.reviewRemainingCash"),
          empty: t("paydayAllocation.reviewEmpty"),
        }}
      />

      <PaydayMobileActionBar
        saving={saving}
        canSave={envelopes.length > 0}
        resetLabel={t("paydayAllocation.reset")}
        saveLabel={t("paydayAllocation.save")}
        onReset={() => void openResetPreview()}
        onSave={() => void onSave()}
      />

      <AllocationEditor
        env={editEnv}
        currency={currency as Currency}
        money={money}
        labels={{
          title: t("paydayAllocation.editTitle"),
          description: t("paydayAllocation.editDesc"),
          currentAmount: t("paydayAllocation.editCurrent"),
          newAmount: t("paydayAllocation.editNew"),
          cancel: t("common.cancel"),
          apply: t("paydayAllocation.editApply"),
          paidLocked: t("paydayAllocation.editPaidLocked"),
        }}
        onOpenChange={(open) => {
          if (!open) setEditEnv(null);
        }}
        onApply={updateAmount}
      />

      <ResetPreviewDialog
        open={resetOpen}
        loading={resetLoading}
        confirming={resetConfirming}
        rows={resetDiff}
        money={money}
        labels={{
          title: t("paydayAllocation.resetPreviewTitle"),
          description: t("paydayAllocation.resetPreviewDesc"),
          empty: t("paydayAllocation.resetPreviewEmpty"),
          added: t("paydayAllocation.resetDiffAdded"),
          removed: t("paydayAllocation.resetDiffRemoved"),
          changed: t("paydayAllocation.resetDiffChanged"),
          before: t("paydayAllocation.resetDiffBefore"),
          after: t("paydayAllocation.resetDiffAfter"),
          cancel: t("common.cancel"),
          confirm: t("paydayAllocation.resetPreviewConfirm"),
          loading: t("paydayAllocation.resetPreviewLoading"),
        }}
        onOpenChange={(open) => {
          if (!resetConfirming) setResetOpen(open);
        }}
        onConfirm={() => void confirmReset()}
      />

      <PaymentConfirmation
        confirmEnv={confirmEnv}
        settlingKey={settlingKey}
        settleAccountId={settleAccountId}
        fundingAccounts={fundingAccounts}
        currency={currency as Currency}
        intlLocale={intlLocale}
        money={money}
        labels={{
          settleConfirmTitle: t("paydayAllocation.settleConfirmTitle"),
          settleGoalConfirmTitle: t("paydayAllocation.settleGoalConfirmTitle"),
          settleConfirm: t("paydayAllocation.settleConfirm"),
          settleGoalConfirm: t("paydayAllocation.settleGoalConfirm"),
          settleSelectAccount: t("paydayAllocation.settleSelectAccount"),
          settleSelectAccountPlaceholder: t(
            "paydayAllocation.settleSelectAccountPlaceholder"
          ),
          amountLabel: t("paydayAllocation.settleAmount"),
          availableBalance: t("paydayAllocation.settleAvailable"),
          balanceAfter: t("paydayAllocation.settleBalanceAfter"),
          insufficientHint: t("paydayAllocation.settleInsufficientHint"),
          cancel: t("common.cancel"),
          saving: t("common.saving"),
          settleConfirmAction: t("paydayAllocation.settleConfirmAction"),
        }}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmEnv(null);
            setSettleAccountId("");
          }
        }}
        onAccountChange={setSettleAccountId}
        onConfirm={() => {
          if (confirmEnv) {
            settleEnvelope(confirmEnv).catch(() => undefined);
          }
        }}
      />
    </div>
  );
}
