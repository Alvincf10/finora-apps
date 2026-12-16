"use client";

import { useI18n } from "@/components/i18n-provider";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SettingsDetailShell } from "@/components/settings/settings-shell";

export default function SettingsLanguagePage() {
  const { t } = useI18n();

  return (
    <SettingsDetailShell
      breadcrumb={[
        { label: t("settings.title"), href: "/settings" },
        { label: t("settings.language") },
      ]}
      title={t("settings.language")}
      description={t("settings.languageDesc")}
    >
      <section className="finora-surface p-4 sm:p-5">
        <LanguageSwitcher />
      </section>
    </SettingsDetailShell>
  );
}
