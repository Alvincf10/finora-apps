import Link from "next/link";
import { cn } from "@/lib/utils";

const TILE_TONES = {
  default: "",
  mint: "mobile-tile-mint",
  sand: "mobile-tile-sand",
  sky: "mobile-tile-sky",
  rose: "mobile-tile-rose",
} as const;

export type MobileTileTone = keyof typeof TILE_TONES;

export function MobileHero({
  className,
  children,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section
      className={cn("mobile-hero space-y-3 px-5 py-6", className)}
      {...props}
    >
      {children}
    </section>
  );
}

export function MobileSection({
  label,
  action,
  className,
  children,
}: {
  label?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      {(label || action) && (
        <div className="flex items-center justify-between gap-3 px-0.5">
          {label ? <p className="mobile-section-label">{label}</p> : <span />}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function MobileTile({
  tone = "default",
  href,
  className,
  children,
  onClick,
}: {
  tone?: MobileTileTone;
  href?: string;
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  const classes = cn(
    "mobile-tile block w-full p-4 text-left touch-manipulation",
    TILE_TONES[tone],
    className
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {children}
      </button>
    );
  }

  return <div className={classes}>{children}</div>;
}

export function MobileTileLabel({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("text-xs font-medium text-on-surface-variant", className)}
      {...props}
    />
  );
}

export function MobileTileValue({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "mt-1.5 font-heading text-xl font-semibold tracking-tight text-foreground",
        className
      )}
      {...props}
    />
  );
}

export function MobileTileHint({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("mt-1 text-[11px] leading-snug text-on-surface-variant", className)}
      {...props}
    />
  );
}

const WALLET_PALETTES = [
  "from-[oklch(0.42_0.1_160)] via-[oklch(0.36_0.08_175)] to-[oklch(0.3_0.06_200)]",
  "from-[oklch(0.4_0.08_230)] via-[oklch(0.35_0.07_250)] to-[oklch(0.3_0.05_270)]",
  "from-[oklch(0.42_0.09_85)] via-[oklch(0.38_0.08_55)] to-[oklch(0.32_0.06_35)]",
  "from-[oklch(0.4_0.08_20)] via-[oklch(0.35_0.07_350)] to-[oklch(0.3_0.05_320)]",
  "from-[oklch(0.38_0.06_200)] via-[oklch(0.34_0.05_180)] to-[oklch(0.28_0.04_160)]",
] as const;

export function walletPalette(index: number) {
  return WALLET_PALETTES[Math.abs(index) % WALLET_PALETTES.length];
}

export function MobileWalletCard({
  title,
  subtitle,
  amount,
  index = 0,
  href,
  className,
}: {
  title: string;
  subtitle?: string;
  amount: string;
  index?: number;
  href?: string;
  className?: string;
}) {
  const body = (
    <div
      className={cn(
        "mobile-wallet-card flex flex-col justify-between bg-gradient-to-br p-5 shadow-sm",
        walletPalette(index),
        className
      )}
    >
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/70">
          {subtitle ?? "Account"}
        </p>
        <p className="mt-1 truncate text-base font-semibold text-white">{title}</p>
      </div>
      <p className="font-heading text-2xl font-semibold tracking-tight text-white">
        {amount}
      </p>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block touch-manipulation active:scale-[0.985]">
        {body}
      </Link>
    );
  }

  return body;
}

export function MobileListRow({
  title,
  subtitle,
  trailing,
  href,
  className,
  onClick,
}: {
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  href?: string;
  className?: string;
  onClick?: () => void;
}) {
  const classes = cn(
    "mobile-tile flex min-h-14 items-center gap-3 px-4 py-3 touch-manipulation",
    className
  );
  const content = (
    <>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{title}</p>
        {subtitle ? (
          <p className="truncate text-xs text-on-surface-variant">{subtitle}</p>
        ) : null}
      </div>
      {trailing ? <div className="shrink-0 text-sm font-medium">{trailing}</div> : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {content}
      </button>
    );
  }

  return <div className={classes}>{content}</div>;
}
