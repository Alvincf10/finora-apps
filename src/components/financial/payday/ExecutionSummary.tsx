"use client";

type Props = {
  title: string;
  planned: number;
  executed: number;
  remaining: number;
  money: (n: number) => string;
  plannedLabel: string;
  executedLabel: string;
  remainingLabel: string;
};

export function ExecutionSummary({
  title,
  planned,
  executed,
  remaining,
  money,
  plannedLabel,
  executedLabel,
  remainingLabel,
}: Props) {
  return (
    <section className="finora-surface p-4 sm:p-5">
      <h2 className="font-heading text-lg font-semibold tracking-tight">
        {title}
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border/70 bg-background/40 p-3">
          <p className="text-xs text-muted-foreground">{plannedLabel}</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
            {money(planned)}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-background/40 p-3">
          <p className="text-xs text-muted-foreground">{executedLabel}</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {money(executed)}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-background/40 p-3">
          <p className="text-xs text-muted-foreground">{remainingLabel}</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
            {money(remaining)}
          </p>
        </div>
      </div>
    </section>
  );
}
