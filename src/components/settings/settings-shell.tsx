"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function SettingsBreadcrumb({
  items,
}: {
  items: Array<{ label: string; href?: string }>;
}) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
    >
      {items.map((item, i) => (
        <span key={`${item.label}-${i}`} className="inline-flex items-center gap-1">
          {i > 0 ? <ChevronRight className="size-3.5 opacity-60" /> : null}
          {item.href ? (
            <Link href={item.href} className="hover:text-foreground hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="text-foreground">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function SettingsDetailHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="min-w-0">
      <h1 className="font-heading text-2xl font-semibold tracking-tight md:text-3xl">
        {title}
      </h1>
      {description ? (
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function SettingsDetailShell({
  breadcrumb,
  title,
  description,
  children,
  className,
}: {
  breadcrumb: Array<{ label: string; href?: string }>;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-5 pb-8 md:space-y-6", className)}>
      <div className="space-y-2">
        <SettingsBreadcrumb items={breadcrumb} />
        <SettingsDetailHeader title={title} description={description} />
      </div>
      {children}
    </div>
  );
}

export function SettingsHubCard({
  href,
  icon: Icon,
  title,
  description,
  summary,
  badge,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  summary?: string;
  badge?: string;
}) {
  return (
    <Link
      href={href}
      className="finora-surface group flex items-start gap-3 p-4 transition-colors hover:border-primary/40 hover:bg-[#15221c]"
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="font-medium">{title}</p>
          {badge ? (
            <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary">
              {badge}
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        {summary ? (
          <p className="mt-2 text-sm tabular-nums text-foreground/90">{summary}</p>
        ) : null}
      </div>
      <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
    </Link>
  );
}
