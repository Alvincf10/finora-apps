"use client";

import { DecisionLabAdvanced } from "@/components/decision-lab-advanced";
import { PurchaseCheckLab } from "@/components/purchase-check-lab";
import { useI18n } from "@/components/i18n-provider";

export default function SimulatorPage() {
  const { t } = useI18n();

  return (
    <div className="space-y-8">
      <PurchaseCheckLab />
      <details className="rounded-xl border border-border bg-card p-4">
        <summary className="cursor-pointer text-sm font-medium">
          {t("simulator.advancedToggle")}
        </summary>
        <div className="mt-4">
          <DecisionLabAdvanced embedded />
        </div>
      </details>
    </div>
  );
}
