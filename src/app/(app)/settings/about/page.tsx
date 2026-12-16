"use client";

import { useI18n } from "@/components/i18n-provider";
import { SettingsDetailShell } from "@/components/settings/settings-shell";

export default function SettingsAboutPage() {
  const { t } = useI18n();

  return (
    <SettingsDetailShell
      breadcrumb={[
        { label: t("settings.title"), href: "/settings" },
        { label: t("settings.aboutTitle") },
      ]}
      title={t("settings.aboutTitle")}
      description={t("settings.aboutDesc")}
    >
      <section className="finora-surface space-y-3 p-4 sm:p-5">
        <div>
          <p className="text-xs text-muted-foreground">{t("settings.aboutProduct")}</p>
          <p className="mt-1 font-heading text-xl font-semibold">FINORA</p>
          <p className="text-sm text-muted-foreground">
            {t("settings.aboutTagline")}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">
            {t("settings.aboutVersion")}
          </p>
          <p className="mt-1 font-mono text-sm tabular-nums">0.1.0</p>
        </div>
        <p className="text-sm text-muted-foreground">
          {t("settings.aboutEngineHint")}
        </p>
      </section>
    </SettingsDetailShell>
  );
}
