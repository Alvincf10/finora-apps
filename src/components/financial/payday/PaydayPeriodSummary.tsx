"use client";

type Metric = {
  label: string;
  value: string;
  hint?: string;
};

type Props = {
  metrics: Metric[];
};

export function PaydayPeriodSummary({ metrics }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {metrics.map((m) => (
        <div
          key={m.label}
          className="finora-surface space-y-1 p-4"
        >
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {m.label}
          </p>
          <p className="font-heading text-lg font-semibold tracking-tight tabular-nums sm:text-xl">
            {m.value}
          </p>
          {m.hint ? (
            <p className="text-[11px] text-muted-foreground">{m.hint}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
