"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { SettingsDetailShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CurrencyAmountInput } from "@/components/currency-amount-input";

type Settings = {
  paydayDay: number;
  monthlySalary: number;
  baseCurrency: Currency;
};

export default function SettingsSalaryPage() {
  const { t, intlLocale } = useI18n();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [salaryMajor, setSalaryMajor] = useState(0);
  const { pending: saving, begin, end } = useSubmitLock();

  useEffect(() => {
    api<Settings>("/api/settings")
      .then((s) => {
        setSettings(s);
        setSalaryMajor(
          fromMinorUnits(s.monthlySalary ?? 0, s.baseCurrency ?? "IDR")
        );
      })
      .catch((e) =>
        toast.error(e instanceof Error ? e.message : t("common.failed"))
      );
  }, [t]);

  const currency = settings?.baseCurrency ?? "IDR";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!settings || saving) return;
    if (!salaryMajor || salaryMajor <= 0) {
      toast.error(t("settings.salaryRequired"));
      return;
    }
    if (!begin()) return;
    try {
      const monthlySalary = toMinorUnits(salaryMajor, settings.baseCurrency);
      const updated = await api<Settings>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ monthlySalary }),
      });
      if ((updated.monthlySalary ?? 0) <= 0) {
        toast.error(t("settings.salarySaveFailed"));
        return;
      }
      setSettings(updated);
      setSalaryMajor(
        fromMinorUnits(updated.monthlySalary, updated.baseCurrency)
      );
      toast.success(
        t("settings.salarySaved", {
          amount: formatMoney(
            updated.monthlySalary,
            updated.baseCurrency,
            intlLocale
          ),
        })
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      end();
    }
  }

  return (
    <SettingsDetailShell
      breadcrumb={[
        { label: t("settings.title"), href: "/settings" },
        { label: t("settings.monthlySalary") },
      ]}
      title={t("settings.monthlySalary")}
      description={t("settings.salaryPageDesc")}
    >
      <form className="finora-surface space-y-4 p-4 sm:p-5" onSubmit={save}>
        <div className="space-y-2">
          <Label>{t("settings.monthlySalary")}</Label>
          <CurrencyAmountInput
            currency={currency}
            value={salaryMajor}
            onValueChange={setSalaryMajor}
            allowEmpty
            placeholder={t("settings.salaryPlaceholder")}
          />
          <p className="text-xs text-muted-foreground">
            {salaryMajor > 0
              ? t("settings.salaryReady", {
                  amount: salaryMajor.toLocaleString(intlLocale),
                })
              : t("settings.salaryHint")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("settings.salaryNotIncomeHint")}
          </p>
        </div>
        <Button type="submit" className="rounded-full" disabled={saving || !settings}>
          {saving ? t("common.saving") : t("common.saveChanges")}
        </Button>
      </form>
    </SettingsDetailShell>
  );
}
