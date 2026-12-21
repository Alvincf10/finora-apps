"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  DECISION_PREFERENCE_LABELS,
  DECISION_PREFERENCES,
  type DecisionPreference,
} from "@/lib/ai/decision-preferences";
import { useI18n } from "@/components/i18n-provider";
import { SettingsDetailShell } from "@/components/settings/settings-shell";
import { cn } from "@/lib/utils";

type Settings = {
  decisionPreference?: DecisionPreference;
};

export default function SettingsDecisionPriorityPage() {
  const { t, locale } = useI18n();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [preference, setPreference] = useState<DecisionPreference>("UNSET");
  const { pending: saving, begin, end } = useSubmitLock();

  useEffect(() => {
    api<Settings>("/api/settings")
      .then((s) => {
        setSettings(s);
        setPreference(s.decisionPreference ?? "UNSET");
      })
      .catch((e) =>
        toast.error(e instanceof Error ? e.message : t("common.failed"))
      );
  }, [t]);

  async function save(next: DecisionPreference) {
    if (saving) return;
    if (!begin()) return;
    setPreference(next);
    try {
      const updated = await api<Settings>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ decisionPreference: next }),
      });
      setSettings(updated);
      setPreference(updated.decisionPreference ?? next);
      toast.success(t("decisionAdvisor.preferenceSaved"));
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
        { label: t("decisionAdvisor.preferenceLabel") },
      ]}
      title={t("decisionAdvisor.preferenceLabel")}
      description={t("decisionAdvisor.preferenceHint")}
    >
      <section className="finora-surface space-y-2 p-4 sm:p-5">
        {DECISION_PREFERENCES.map((code) => {
          const selected = preference === code;
          return (
            <button
              key={code}
              type="button"
              disabled={saving || !settings}
              onClick={() => void save(code)}
              className={cn(
                "flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors",
                selected
                  ? "border-primary/50 bg-primary/10"
                  : "border-border bg-card hover:border-primary/30"
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                  selected
                    ? "border-primary bg-primary"
                    : "border-muted-foreground/40"
                )}
              >
                {selected ? (
                  <span className="size-1.5 rounded-full bg-primary-foreground" />
                ) : null}
              </span>
              <span>
                {
                  DECISION_PREFERENCE_LABELS[code][
                    locale === "en" ? "en" : "id"
                  ]
                }
              </span>
            </button>
          );
        })}
      </section>
    </SettingsDetailShell>
  );
}
