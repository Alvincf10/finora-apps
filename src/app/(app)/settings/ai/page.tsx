"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client-api";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { useI18n } from "@/components/i18n-provider";
import { SettingsDetailShell } from "@/components/settings/settings-shell";
import { cn } from "@/lib/utils";

type Settings = {
  aiAssistEnabled?: boolean;
};

export default function SettingsAiPage() {
  const { t } = useI18n();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const { pending: saving, begin, end } = useSubmitLock();

  useEffect(() => {
    api<Settings>("/api/settings")
      .then((s) => {
        setSettings(s);
        setEnabled(Boolean(s.aiAssistEnabled));
      })
      .catch((e) =>
        toast.error(e instanceof Error ? e.message : t("common.failed"))
      );
  }, [t]);

  async function saveAiAssist(next: boolean) {
    if (saving) return;
    if (!begin()) return;
    setEnabled(next);
    try {
      const updated = await api<Settings>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({ aiAssistEnabled: next }),
      });
      setSettings(updated);
      setEnabled(Boolean(updated.aiAssistEnabled));
      toast.success(
        updated.aiAssistEnabled
          ? t("settings.aiAssistEnabledToast")
          : t("settings.aiAssistDisabledToast")
      );
    } catch (error) {
      setEnabled(!next);
      toast.error(error instanceof Error ? error.message : t("common.failed"));
    } finally {
      end();
    }
  }

  return (
    <SettingsDetailShell
      breadcrumb={[
        { label: t("settings.title"), href: "/settings" },
        { label: t("settings.aiAssist") },
      ]}
      title={t("settings.aiAssist")}
      description={t("settings.aiAssistDesc")}
    >
      <section className="finora-surface space-y-4 p-4 sm:p-5">
        <label
          className={cn(
            "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm",
            saving && "opacity-60"
          )}
        >
          <input
            type="checkbox"
            className="mt-1 size-4 accent-[#35D99A]"
            checked={enabled}
            disabled={saving || !settings}
            onChange={(e) => void saveAiAssist(e.target.checked)}
          />
          <span>
            <span className="font-medium">{t("settings.aiAssistEnable")}</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {t("settings.aiReadonlyHint")}
            </span>
          </span>
        </label>
        <ul className="space-y-2 text-sm text-muted-foreground">
          <li>• {t("settings.aiRuleExplain")}</li>
          <li>• {t("settings.aiRuleNoWrite")}</li>
          <li>• {t("settings.aiRuleDisable")}</li>
        </ul>
      </section>
    </SettingsDetailShell>
  );
}
