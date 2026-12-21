"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import type { Currency } from "@/types";
import { getPayCycleBounds } from "@/lib/financial/pay-cycle-bounds";
import { useI18n } from "@/components/i18n-provider";
import { SettingsDetailShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Settings = {
  paydayDay: number;
  monthlySalary: number;
  baseCurrency: Currency;
};

export default function SettingsPayPeriodPage() {
  const { t } = useI18n();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [paydayDay, setPaydayDay] = useState(25);
  const { pending: saving, begin, end } = useSubmitLock();

  useEffect(() => {
    api<Settings>("/api/settings")
      .then((s) => {
        setSettings(s);
        setPaydayDay(s.paydayDay ?? 25);
      })
      .catch((e) =>
        toast.error(e instanceof Error ? e.message : t("common.failed"))
      );
  }, [t]);

  const cycle = useMemo(() => {
    try {
      return getPayCycleBounds(paydayDay);
    } catch {
      return null;
    }
  }, [paydayDay]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!begin()) return;
    try {
      const updated = await api<Settings>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ paydayDay }),
      });
      setSettings(updated);
      setPaydayDay(updated.paydayDay);
      toast.success(t("settings.payPeriodSaved", { day: updated.paydayDay }));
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
        { label: t("settings.payPeriodTitle") },
      ]}
      title={t("settings.payPeriodTitle")}
      description={t("settings.payPeriodDesc")}
    >
      <form className="finora-surface space-y-4 p-4 sm:p-5" onSubmit={save}>
        <div className="space-y-2">
          <Label htmlFor="paydayDay">{t("settings.payday")}</Label>
          <Input
            id="paydayDay"
            type="number"
            min={1}
            max={28}
            value={paydayDay}
            onChange={(e) => setPaydayDay(Number(e.target.value))}
            required
            className="h-10 max-w-xs rounded-xl"
          />
          <p className="text-xs text-muted-foreground">
            {t("settings.paydayHint")}
          </p>
        </div>

        {cycle ? (
          <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
            <p className="text-muted-foreground">{t("settings.currentCycle")}</p>
            <p className="mt-1 font-medium tabular-nums">{cycle.label}</p>
          </div>
        ) : null}

        <Button
          type="submit"
          className="rounded-full"
          disabled={saving || !settings || paydayDay === settings.paydayDay}
        >
          {saving ? t("common.saving") : t("common.saveChanges")}
        </Button>
      </form>
    </SettingsDetailShell>
  );
}
