"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { formatMoney, toMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { AiExplainer } from "@/components/ai-explainer";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { CurrencyAmountInput } from "@/components/currency-amount-input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  PurchaseCheckResult,
  PurchaseReasonCode,
  PurchaseWhenMonths,
} from "@/lib/financial/decision/purchase-check";

const REASON_KEYS: Record<PurchaseReasonCode, string> = {
  HISTORY_USED: "simulator.reasonHistoryUsed",
  HISTORY_FALLBACK_CURRENT: "simulator.reasonHistoryFallback",
  HISTORY_THIN: "simulator.reasonHistoryThin",
  CASH_AFTER_NEGATIVE: "simulator.reasonCashNegative",
  CASH_AFTER_BELOW_BUFFER: "simulator.reasonBelowBuffer",
  BUFFER_KEPT: "simulator.reasonBufferKept",
  SPARE_NEGATIVE: "simulator.reasonSpareNegative",
  WAIT_HELPS: "simulator.reasonWaitHelps",
  WAIT_DOES_NOT_HELP: "simulator.reasonWaitNoHelp",
  ESSENTIALS_UNKNOWN: "simulator.reasonEssentialsUnknown",
  READ_ONLY: "simulator.reasonReadOnly",
};

export function PurchaseCheckLab() {
  const { t, intlLocale } = useI18n();
  const [itemName, setItemName] = useState("");
  const [price, setPrice] = useState(0);
  const [whenMonths, setWhenMonths] = useState<PurchaseWhenMonths>(0);
  const [currency, setCurrency] = useState<Currency>("IDR");
  const [result, setResult] = useState<PurchaseCheckResult | null>(null);
  const { pending: busy, begin, end } = useSubmitLock();

  useEffect(() => {
    api<{ currency: Currency }>("/api/financial-summary")
      .then((summary) => setCurrency(summary.currency))
      .catch(() => undefined);
  }, []);

  const money = useMemo(
    () => (n: number) => formatMoney(n, (result?.snapshot.currency as Currency) ?? currency, intlLocale),
    [currency, intlLocale, result]
  );

  async function runCheck() {
    if (busy) return;
    const name = itemName.trim();
    if (!name || !(price > 0)) {
      toast.error(t("simulator.needItem"));
      return;
    }
    if (!begin()) return;
    try {
      const data = await api<PurchaseCheckResult>("/api/purchase-check", {
        method: "POST",
        body: JSON.stringify({
          name,
          amount: toMinorUnits(price, currency),
          whenMonths,
        }),
      });
      setResult(data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      end();
    }
  }

  const verdictTitle =
    result?.verdict === "SAFE"
      ? t("simulator.verdictSafe")
      : result?.verdict === "TIGHT"
        ? t("simulator.verdictTight")
        : result?.verdict === "RISKY"
          ? t("simulator.verdictRisky")
          : result
            ? t("simulator.verdictInsufficient")
            : null;

  const verdictDesc =
    result?.verdict === "SAFE"
      ? t("simulator.verdictSafeDesc", { months: String(result.bufferMonths) })
      : result?.verdict === "TIGHT"
        ? t("simulator.verdictTightDesc")
        : result?.verdict === "RISKY"
          ? t("simulator.verdictRiskyDesc")
          : result
            ? t("simulator.verdictInsufficientDesc")
            : null;

  const verdictClass =
    result?.verdict === "SAFE"
      ? "border-emerald-500/40 bg-emerald-500/10"
      : result?.verdict === "TIGHT"
        ? "border-amber-500/40 bg-amber-500/10"
        : result?.verdict === "RISKY"
          ? "border-destructive/40 bg-destructive/10"
          : "border-border bg-card";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            {t("simulator.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t("simulator.subtitle")}
          </p>
        </div>
        <p className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
          Read-only · tidak menulis ledger
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("simulator.purchaseTitle")}</CardTitle>
          <CardDescription>{t("simulator.purchaseDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="purchase-item">{t("simulator.itemName")}</Label>
            <Input
              id="purchase-item"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              maxLength={80}
              placeholder={t("simulator.itemNamePlaceholder")}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("simulator.itemPrice")}</Label>
            <CurrencyAmountInput
              key={`price-${currency}`}
              currency={currency}
              onValueChange={setPrice}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="purchase-when">{t("simulator.whenLabel")}</Label>
            <select
              id="purchase-when"
              className="flex h-9 w-full rounded-md border px-3 text-sm"
              value={whenMonths}
              onChange={(e) =>
                setWhenMonths(Number(e.target.value) as PurchaseWhenMonths)
              }
            >
              <option value={0}>{t("simulator.whenNow")}</option>
              <option value={1}>{t("simulator.whenNext")}</option>
              <option value={3}>{t("simulator.whenThree")}</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <Button
              onClick={() => void runCheck()}
              disabled={busy}
              className="w-full rounded-full md:w-auto"
            >
              {t("simulator.checkPurchase")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {result && verdictTitle ? (
        <Card className={verdictClass}>
          <CardHeader>
            <CardTitle>{verdictTitle}</CardTitle>
            <CardDescription>{verdictDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              {result.snapshot.usedCurrentPeriodFallback
                ? t("simulator.basedOnCurrent")
                : t("simulator.basedOnHistory", {
                    count: String(result.snapshot.historyMonthsUsed),
                  })}
            </p>
            <div className="grid gap-2 md:grid-cols-2">
              <p>
                {t("simulator.avgIncome")}{" "}
                <span className="font-mono">{money(result.snapshot.avgIncome)}</span>
              </p>
              <p>
                {t("simulator.avgExpense")}{" "}
                <span className="font-mono">{money(result.snapshot.avgExpense)}</span>
              </p>
              <p>
                {t("simulator.monthlySpare")}{" "}
                <span className="font-mono">{money(result.monthlySpare)}</span>
              </p>
              <p>
                {t("simulator.liquidNow")}{" "}
                <span className="font-mono">{money(result.liquidNow)}</span>
              </p>
              <p>
                {t("simulator.projectedLiquid")}{" "}
                <span className="font-mono">{money(result.projectedLiquid)}</span>
              </p>
              <p>
                {t("simulator.cashAfter")}{" "}
                <span className="font-mono">{money(result.cashAfter)}</span>
              </p>
              {result.coverageMonthsAfter != null ? (
                <p>
                  {t("simulator.coverageAfter")}{" "}
                  <span className="font-mono">
                    {t("simulator.months", {
                      count: String(result.coverageMonthsAfter),
                    })}
                  </span>
                </p>
              ) : null}
            </div>
            <p>
              {result.suggestedWaitMonths == null
                ? t("simulator.cannotWait")
                : result.suggestedWaitMonths === 0
                  ? t("simulator.suggestedWaitNow")
                  : t("simulator.suggestedWait", {
                      count: String(result.suggestedWaitMonths),
                    })}
            </p>
            <ul className="space-y-1 text-muted-foreground">
              {result.reasons.map((code) => (
                <li key={code}>· {t(REASON_KEYS[code])}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {result ? (
        <AiExplainer
          key={`${result.itemName}:${result.amount}:${result.whenMonths}:${result.verdict}`}
          contextType="purchase_check"
          contextRef={{
            purchaseName: result.itemName,
            purchaseAmount: result.amount,
            purchaseWhenMonths: result.whenMonths,
          }}
          title={t("simulator.purchaseExplainerTitle")}
          description={t("simulator.purchaseExplainerDesc")}
          defaultQuestion={t("simulator.purchaseExplainQuestion")}
        />
      ) : null}
    </div>
  );
}
