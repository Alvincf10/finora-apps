"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/client-api";
import type { Currency } from "@/types";
import { useI18n } from "@/components/i18n-provider";
import { SettingsDetailShell } from "@/components/settings/settings-shell";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

type Settings = {
  name: string;
  email: string;
  baseCurrency: Currency;
};

export default function SettingsProfilePage() {
  const { data } = useSession();
  const { t } = useI18n();
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    api<Settings>("/api/settings")
      .then(setSettings)
      .catch((e) => toast.error(e instanceof Error ? e.message : t("common.failed")));
  }, [t]);

  return (
    <SettingsDetailShell
      breadcrumb={[
        { label: t("settings.title"), href: "/settings" },
        { label: t("settings.profile") },
      ]}
      title={t("settings.profile")}
      description={t("settings.profileDesc")}
    >
      <section className="finora-surface space-y-4 p-4 sm:p-5">
        <div className="space-y-2">
          <Label>{t("common.name")}</Label>
          <Input
            value={data?.user?.name ?? settings?.name ?? ""}
            readOnly
            className="h-10 rounded-xl"
          />
        </div>
        <div className="space-y-2">
          <Label>{t("common.email")}</Label>
          <div className="relative">
            <Input
              value={data?.user?.email ?? settings?.email ?? ""}
              readOnly
              className="h-10 rounded-xl pr-10"
            />
            <Lock className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("settings.emailLockedHint")}
          </p>
        </div>
        <div className="space-y-2">
          <Label>{t("settings.baseCurrency")}</Label>
          <Input
            value={String(
              (data?.user as { baseCurrency?: string } | undefined)
                ?.baseCurrency ??
                settings?.baseCurrency ??
                "IDR"
            )}
            readOnly
            className="h-10 rounded-xl"
          />
          <p className="text-xs text-muted-foreground">
            {t("settings.hubCurrencyDesc")}
          </p>
        </div>
      </section>
    </SettingsDetailShell>
  );
}
