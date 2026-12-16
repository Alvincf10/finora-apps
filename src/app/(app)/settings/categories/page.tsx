"use client";

import { useI18n } from "@/components/i18n-provider";
import { SettingsDetailShell } from "@/components/settings/settings-shell";
import { SettingsCategories } from "@/components/settings-categories";

export default function SettingsCategoriesPage() {
  const { t } = useI18n();

  return (
    <SettingsDetailShell
      breadcrumb={[
        { label: t("settings.title"), href: "/settings" },
        { label: t("settings.categories") },
      ]}
      title={t("settings.categories")}
      description={t("settings.categoriesDesc")}
    >
      <SettingsCategories />
    </SettingsDetailShell>
  );
}
