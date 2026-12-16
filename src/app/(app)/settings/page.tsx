"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  Bot,
  CalendarDays,
  CreditCard,
  FolderTree,
  Languages,
  MessageCircle,
  Palette,
  Scale,
  UserRound,
  Wallet,
} from "lucide-react";
import { api } from "@/lib/client-api";
import { formatMoney, fromMinorUnits } from "@/lib/money";
import type { Currency } from "@/types";
import {
  DECISION_PREFERENCE_LABELS,
  type DecisionPreference,
} from "@/lib/ai/decision-preferences";
import { useI18n } from "@/components/i18n-provider";
import { SettingsHubCard } from "@/components/settings/settings-shell";

type Settings = {
  paydayDay: number;
  monthlySalary: number;
  baseCurrency: Currency;
  name: string;
  email: string;
  decisionPreference?: DecisionPreference;
  aiAssistEnabled?: boolean;
};

type Account = { _id: string; isActive?: boolean };
type Category = { _id: string };

export default function SettingsHubPage() {
  const { data: session } = useSession();
  const { theme } = useTheme();
  const { t, intlLocale, locale } = useI18n();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [categoryCount, setCategoryCount] = useState<number | null>(null);
  const [accountCount, setAccountCount] = useState<number | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [s, cats, accounts] = await Promise.all([
          api<Settings>("/api/settings"),
          api<Category[]>("/api/categories"),
          api<Account[]>("/api/accounts"),
        ]);
        setSettings(s);
        setCategoryCount(cats.length);
        setAccountCount(accounts.filter((a) => a.isActive !== false).length);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : t("common.failed"));
      }
    })();
  }, [t]);

  const currency = settings?.baseCurrency ?? "IDR";
  const salaryLabel =
    settings && settings.monthlySalary > 0
      ? formatMoney(settings.monthlySalary, currency, intlLocale)
      : t("settings.hubSalaryUnset");
  const pref = settings?.decisionPreference ?? "UNSET";
  const prefLabel =
    DECISION_PREFERENCE_LABELS[pref]?.[locale === "en" ? "en" : "id"] ?? pref;
  const themeLabel =
    theme === "light"
      ? t("settings.themeLight")
      : theme === "dark"
        ? t("settings.themeDark")
        : t("settings.themeSystem");

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
          {t("settings.title")}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {t("settings.hubSubtitle")}
        </p>
      </div>

      <section className="finora-surface overflow-hidden border-primary/30 bg-gradient-to-br from-primary/20 via-[#111C18] to-[#0B1411] p-5 sm:p-6">
        <p className="text-xs font-medium uppercase tracking-wide text-primary">
          FINORA
        </p>
        <h2 className="mt-1 font-heading text-xl font-semibold md:text-2xl">
          {t("settings.hubBannerTitle")}
        </h2>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">
          {t("settings.hubBannerDesc")}
        </p>
        <p className="mt-3 text-sm">
          {session?.user?.name ?? settings?.name ?? "—"}
          <span className="text-muted-foreground">
            {" · "}
            {session?.user?.email ?? settings?.email ?? "—"}
          </span>
        </p>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("settings.groupAccount")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <SettingsHubCard
            href="/settings/profile"
            icon={UserRound}
            title={t("settings.profile")}
            description={t("settings.profileDesc")}
            summary={session?.user?.name ?? settings?.name}
          />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("settings.groupFinancial")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <SettingsHubCard
            href="/settings/categories"
            icon={FolderTree}
            title={t("settings.categories")}
            description={t("settings.categoriesDesc")}
            summary={
              categoryCount == null
                ? "…"
                : t("settings.hubCategoryCount", { count: categoryCount })
            }
          />
          <SettingsHubCard
            href="/accounts"
            icon={Wallet}
            title={t("nav.accounts")}
            description={t("settings.hubAccountsDesc")}
            summary={
              accountCount == null
                ? "…"
                : t("settings.hubAccountCount", { count: accountCount })
            }
          />
          <SettingsHubCard
            href="/settings/profile"
            icon={CreditCard}
            title={t("settings.baseCurrency")}
            description={t("settings.hubCurrencyDesc")}
            summary={t("settings.hubCurrencySummary", { currency })}
          />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("settings.groupPlanning")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <SettingsHubCard
            href="/settings/pay-period"
            icon={CalendarDays}
            title={t("settings.payPeriodTitle")}
            description={t("settings.payPeriodDesc")}
            summary={
              settings
                ? t("settings.hubPaydaySummary", { day: settings.paydayDay })
                : "…"
            }
          />
          <SettingsHubCard
            href="/settings/salary"
            icon={Wallet}
            title={t("settings.monthlySalary")}
            description={t("settings.salaryPageDesc")}
            summary={salaryLabel}
          />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("settings.groupAi")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <SettingsHubCard
            href="/settings/ai"
            icon={Bot}
            title={t("settings.aiAssist")}
            description={t("settings.aiAssistDesc")}
            summary={
              settings?.aiAssistEnabled
                ? t("settings.hubAiOn")
                : t("settings.hubAiOff")
            }
            badge={
              settings?.aiAssistEnabled
                ? t("settings.hubAiOn")
                : undefined
            }
          />
          <SettingsHubCard
            href="/settings/decision-priority"
            icon={Scale}
            title={t("decisionAdvisor.preferenceLabel")}
            description={t("decisionAdvisor.preferenceHint")}
            summary={prefLabel}
          />
          <SettingsHubCard
            href="/whatsapp"
            icon={MessageCircle}
            title={t("nav.whatsapp")}
            description={t("settings.hubWhatsappDesc")}
          />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("settings.groupApp")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <SettingsHubCard
            href="/settings/appearance"
            icon={Palette}
            title={t("settings.theme")}
            description={t("settings.themeDesc")}
            summary={themeLabel}
          />
          <SettingsHubCard
            href="/settings/language"
            icon={Languages}
            title={t("settings.language")}
            description={t("settings.languageDesc")}
            summary={locale === "en" ? "English" : "Bahasa Indonesia"}
          />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("settings.groupAbout")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <SettingsHubCard
            href="/settings/about"
            icon={Scale}
            title={t("settings.aboutTitle")}
            description={t("settings.aboutDesc")}
            summary="v0.1.0"
          />
        </div>
      </section>
    </div>
  );
}
