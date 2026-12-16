"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Wallet,
  PiggyBank,
  Landmark,
  Target,
  BarChart3,
  Settings,
  LogOut,
  Lightbulb,
  Receipt,
  Sparkles,
  Ellipsis,
  HeartPulse,
  Workflow,
  FlaskConical,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { useT } from "@/components/i18n-provider";
import { LanguageSwitcher } from "@/components/language-switcher";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { AlertsBell } from "@/components/alerts-bell";
import { prefetchPrimaryTabs } from "@/lib/use-api";

type NavItem = {
  href: string;
  labelKey: string;
  icon: LucideIcon;
  featured?: boolean;
};

const navGroupDefs: ReadonlyArray<{
  labelKey: string;
  items: ReadonlyArray<NavItem>;
}> = [
  {
    labelKey: "nav.overview",
    items: [
      { href: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
      {
        href: "/financial-health",
        labelKey: "nav.financialHealth",
        icon: HeartPulse,
      },
    ],
  },
  {
    labelKey: "nav.money",
    items: [
      { href: "/accounts", labelKey: "nav.accounts", icon: Wallet },
      {
        href: "/transactions",
        labelKey: "nav.transactions",
        icon: ArrowLeftRight,
      },
      { href: "/budget", labelKey: "nav.budget", icon: PiggyBank },
    ],
  },
  {
    labelKey: "nav.planning",
    items: [
      {
        href: "/payday",
        labelKey: "nav.paydayAllocation",
        icon: WalletCards,
        featured: true,
      },
      { href: "/debts", labelKey: "nav.debts", icon: Landmark },
      { href: "/fixed-costs", labelKey: "nav.fixedCosts", icon: Receipt },
      { href: "/goals", labelKey: "nav.goals", icon: Target },
    ],
  },
  {
    labelKey: "nav.insights",
    items: [
      { href: "/reports", labelKey: "nav.cashFlow", icon: Workflow },
      { href: "/reports/weekly", labelKey: "nav.analytics", icon: BarChart3 },
      {
        href: "/simulator",
        labelKey: "nav.simulator",
        icon: FlaskConical,
      },
      {
        href: "/insights",
        labelKey: "nav.financialInsights",
        icon: Lightbulb,
      },
    ],
  },
];

const systemNav: ReadonlyArray<NavItem> = [
  { href: "/whatsapp", labelKey: "nav.whatsapp", icon: Sparkles },
  { href: "/settings", labelKey: "nav.settings", icon: Settings },
];

const mobileTabDefs = [
  { href: "/dashboard", labelKey: "nav.home", icon: LayoutDashboard },
  {
    href: "/transactions",
    labelKey: "nav.transactions",
    icon: ArrowLeftRight,
  },
  {
    href: "/payday",
    labelKey: "nav.payday",
    icon: WalletCards,
    center: true,
  },
  { href: "/insights", labelKey: "nav.insights", icon: Lightbulb },
] as const;

function isActivePath(pathname: string, href: string) {
  if (href === "/reports") {
    return pathname === "/reports";
  }
  if (href === "/budget") {
    return pathname === "/budget" || pathname.startsWith("/budget/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function pageTitle(pathname: string, t: (key: string) => string) {
  if (pathname.startsWith("/debts/crush")) return t("debtCrush.title");
  if (pathname.startsWith("/debts/history")) return t("debts.historyTitle");
  for (const group of navGroupDefs) {
    for (const item of group.items) {
      if (isActivePath(pathname, item.href)) return t(item.labelKey);
    }
  }
  for (const item of systemNav) {
    if (isActivePath(pathname, item.href)) return t(item.labelKey);
  }
  if (pathname.startsWith("/alerts")) return t("nav.alerts");
  return "Finora";
}

function NavLinks({
  onNavigate,
  variant = "list",
  includeSystem = false,
}: {
  onNavigate?: () => void;
  variant?: "list" | "grid";
  includeSystem?: boolean;
}) {
  const pathname = usePathname();
  const t = useT();
  const groups = includeSystem
    ? [
        ...navGroupDefs,
        { labelKey: "nav.system", items: systemNav },
      ]
    : navGroupDefs;

  if (variant === "grid") {
    return (
      <nav className="flex flex-col gap-6">
        {groups.map((group) => (
          <div key={group.labelKey} className="space-y-2.5">
            <p className="mobile-section-label px-1">{t(group.labelKey)}</p>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActivePath(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "flex min-h-[5.25rem] flex-col items-center justify-center gap-2 rounded-[1.35rem] px-2 py-3 text-center text-[11px] font-medium leading-tight touch-manipulation transition-transform active:scale-[0.98]",
                      active
                        ? "bg-primary-container text-on-primary-container"
                        : item.featured
                          ? "bg-primary-container/50 text-on-primary-container"
                          : "bg-surface-container-high text-on-surface-variant"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-10 items-center justify-center rounded-2xl transition-colors",
                        active
                          ? "bg-primary text-primary-foreground"
                          : item.featured
                            ? "bg-primary/15 text-primary"
                            : "bg-surface-container-highest text-foreground"
                      )}
                    >
                      <Icon className="size-5" strokeWidth={active ? 2.25 : 2} />
                    </span>
                    <span className="line-clamp-2">{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    );
  }

  return (
    <nav className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.labelKey} className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {t(group.labelKey)}
          </p>
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all touch-manipulation",
                  active
                    ? "bg-primary/15 font-medium text-primary"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/80 hover:text-sidebar-foreground"
                )}
              >
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                    active
                      ? "bg-primary/20 text-primary"
                      : item.featured
                        ? "bg-primary/10 text-primary"
                        : "bg-muted/70 text-muted-foreground group-hover:bg-muted group-hover:text-foreground"
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.75} />
                </span>
                <span className="truncate">{t(item.labelKey)}</span>
                {item.featured && !active ? (
                  <span className="ml-auto size-1.5 shrink-0 rounded-full bg-primary/70" />
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data } = useSession();
  const pathname = usePathname();
  const t = useT();
  const [moreOpen, setMoreOpen] = useState(false);
  const title = pageTitle(pathname, t);
  const tabActive = mobileTabDefs.some((tab) =>
    isActivePath(pathname, tab.href)
  );
  const isHome = isActivePath(pathname, "/dashboard");

  useEffect(() => {
    prefetchPrimaryTabs();
  }, []);

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto flex min-h-dvh max-w-[1440px]">
        <aside className="sticky top-0 hidden h-dvh w-[15.5rem] shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-4 md:flex">
          <div className="mb-6 px-2">
            <p className="font-heading text-xl font-semibold tracking-tight text-primary">
              FINORA
            </p>
            <p className="text-xs text-muted-foreground">{t("nav.tagline")}</p>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain pr-1">
            <NavLinks />
          </div>
          <div className="mt-auto space-y-3 pt-4">
            <Separator className="bg-border" />
            <div className="space-y-1">
              {systemNav.map((item) => {
                const Icon = item.icon;
                const active = isActivePath(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                      active
                        ? "bg-primary/15 font-medium text-primary"
                        : "text-sidebar-foreground/70 hover:bg-sidebar-accent/80 hover:text-sidebar-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-8 items-center justify-center rounded-lg",
                        active
                          ? "bg-primary/20 text-primary"
                          : item.href === "/whatsapp"
                            ? "bg-secondary/15 text-secondary"
                            : "bg-muted/70 text-muted-foreground"
                      )}
                    >
                      <Icon className="size-4" strokeWidth={1.75} />
                    </span>
                    {t(item.labelKey)}
                  </Link>
                );
              })}
            </div>
            <LanguageSwitcher compact className="px-1" />
            <div className="rounded-xl border border-border bg-surface-elevated px-3 py-2.5 text-sm">
              <p className="font-medium">{data?.user?.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {data?.user?.email}
              </p>
            </div>
            <Button
              variant="ghost"
              className="w-full justify-start text-muted-foreground"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              <LogOut className="mr-2 size-4" />
              {t("common.signOut")}
            </Button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-border/60 bg-background/90 backdrop-blur-md pt-[env(safe-area-inset-top)]">
            <div className="flex h-14 items-center gap-2 px-4 md:h-16 md:px-8">
              <div className="min-w-0 flex-1">
                {isHome ? (
                  <div className="md:hidden">
                    <p className="truncate font-heading text-[1.35rem] font-semibold tracking-tight text-foreground">
                      Finora
                    </p>
                  </div>
                ) : (
                  <div className="md:hidden">
                    <p className="truncate text-[11px] font-medium text-muted-foreground">
                      Finora
                    </p>
                    <p className="truncate font-heading text-base font-semibold tracking-tight">
                      {title}
                    </p>
                  </div>
                )}
                <div className="hidden md:block">
                  <p className="truncate text-sm text-muted-foreground">
                    {title}
                  </p>
                </div>
              </div>
              <AlertsBell className="size-10 rounded-full border border-border bg-card text-muted-foreground hover:bg-surface-elevated hover:text-foreground" />
              <Button
                variant="ghost"
                size="icon"
                className="size-10 shrink-0 touch-manipulation rounded-full text-muted-foreground hover:bg-surface-elevated md:hidden"
                onClick={() => setMoreOpen(true)}
                aria-label={t("nav.moreMenu")}
              >
                <Ellipsis className="size-5" />
              </Button>
              <div className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary md:flex">
                {(data?.user?.name ?? "U").slice(0, 1).toUpperCase()}
              </div>
            </div>
          </header>

          <main className="flex-1 overflow-x-hidden px-4 py-3 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:p-8 md:pb-8">
            {children}
          </main>

          <nav
            className="fixed inset-x-0 bottom-0 z-30 md:hidden pb-[env(safe-area-inset-bottom)]"
            aria-label={t("nav.mainNav")}
          >
            <div className="mx-3 mb-3 rounded-[1.75rem] border border-border bg-card/95 px-1 backdrop-blur-xl">
              <div className="mx-auto grid h-[4.25rem] max-w-lg grid-cols-5">
                {mobileTabDefs.map((tab) => {
                  const Icon = tab.icon;
                  const active = isActivePath(pathname, tab.href);
                  const isCenter = "center" in tab && tab.center;

                  if (isCenter) {
                    return (
                      <Link
                        key={tab.href}
                        href={tab.href}
                        className="relative flex flex-col items-center justify-center touch-manipulation"
                      >
                        <span
                          className={cn(
                            "-mt-5 flex size-12 items-center justify-center rounded-2xl transition-transform active:scale-95",
                            active
                              ? "bg-primary text-primary-foreground shadow-[0_6px_16px_color-mix(in_srgb,var(--primary)_35%,transparent)]"
                              : "bg-primary-container text-on-primary-container"
                          )}
                        >
                          <Icon className="size-5" strokeWidth={2.25} />
                        </span>
                        <span
                          className={cn(
                            "mt-1 text-[10px] font-semibold tracking-wide",
                            active ? "text-primary" : "text-muted-foreground"
                          )}
                        >
                          {t(tab.labelKey)}
                        </span>
                      </Link>
                    );
                  }

                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      className={cn(
                        "flex flex-col items-center justify-center gap-1 touch-manipulation transition-colors",
                        active ? "text-primary" : "text-muted-foreground"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                          active && "bg-primary-container"
                        )}
                      >
                        <Icon
                          className="size-5"
                          strokeWidth={active ? 2.35 : 1.9}
                        />
                      </span>
                      <span
                        className={cn(
                          "text-[11px] leading-none",
                          active ? "font-semibold" : "font-medium"
                        )}
                      >
                        {t(tab.labelKey)}
                      </span>
                    </Link>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setMoreOpen(true)}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 touch-manipulation transition-colors",
                    !tabActive ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                      !tabActive && "bg-primary-container"
                    )}
                  >
                    <Ellipsis
                      className="size-5"
                      strokeWidth={!tabActive ? 2.35 : 1.9}
                    />
                  </span>
                  <span
                    className={cn(
                      "text-[11px] leading-none",
                      !tabActive ? "font-semibold" : "font-medium"
                    )}
                  >
                    {t("common.more")}
                  </span>
                </button>
              </div>
            </div>
          </nav>

          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetContent
              side="bottom"
              showCloseButton={false}
              className="max-h-[88dvh] gap-0 rounded-t-[1.85rem] border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
            >
              <div
                className="mx-auto mt-2 mb-1 h-1 w-10 shrink-0 rounded-full bg-outline-variant/70"
                aria-hidden
              />
              <SheetHeader className="text-left">
                <SheetTitle className="font-heading text-foreground">
                  Finora
                </SheetTitle>
                <SheetDescription className="text-muted-foreground">
                  {data?.user?.name ?? t("common.menu")} · {t("nav.allPages")}
                </SheetDescription>
              </SheetHeader>
              <div className="overflow-y-auto overscroll-contain px-4 pb-5">
                <LanguageSwitcher compact className="mb-4" />
                <NavLinks
                  variant="grid"
                  includeSystem
                  onNavigate={() => setMoreOpen(false)}
                />
                <Separator className="my-4 bg-border" />
                <Button
                  variant="ghost"
                  className="w-full min-h-12 justify-start rounded-2xl bg-card text-muted-foreground hover:bg-surface-elevated hover:text-foreground"
                  onClick={() => {
                    setMoreOpen(false);
                    signOut({ callbackUrl: "/login" });
                  }}
                >
                  <LogOut className="mr-2 size-4" />
                  {t("common.signOut")}
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </div>
  );
}
