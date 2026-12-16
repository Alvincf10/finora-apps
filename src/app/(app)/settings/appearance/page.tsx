"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { useI18n } from "@/components/i18n-provider";
import { SettingsDetailShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function SettingsAppearancePage() {
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const active = mounted ? theme : undefined;

  return (
    <SettingsDetailShell
      breadcrumb={[
        { label: t("settings.title"), href: "/settings" },
        { label: t("settings.theme") },
      ]}
      title={t("settings.theme")}
      description={t("settings.themeDesc")}
    >
      <section className="finora-surface p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-card p-1">
          {(
            [
              ["light", t("settings.themeLight")],
              ["dark", t("settings.themeDark")],
              ["system", t("settings.themeSystem")],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              variant="ghost"
              className={cn(
                "h-11 rounded-lg",
                active === value && "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
              )}
              onClick={() => setTheme(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {t("settings.themePersistHint")}
        </p>
      </section>
    </SettingsDetailShell>
  );
}
