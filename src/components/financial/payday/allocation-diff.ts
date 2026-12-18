import type { PaydayEnvelope } from "./types";

export type EnvelopeDiffRow = {
  key: string;
  label: string;
  kind: string;
  before: number;
  after: number;
  delta: number;
  change: "added" | "removed" | "changed" | "same";
};

export function diffEnvelopes(
  current: PaydayEnvelope[],
  suggested: PaydayEnvelope[]
): EnvelopeDiffRow[] {
  const beforeMap = new Map(current.map((e) => [e.key, e]));
  const afterMap = new Map(suggested.map((e) => [e.key, e]));
  const keys = new Set([...beforeMap.keys(), ...afterMap.keys()]);
  const rows: EnvelopeDiffRow[] = [];

  for (const key of keys) {
    const beforeEnv = beforeMap.get(key);
    const afterEnv = afterMap.get(key);
    const before = beforeEnv?.amount ?? 0;
    const after = afterEnv?.amount ?? 0;
    const label = afterEnv?.label ?? beforeEnv?.label ?? key;
    const kind = afterEnv?.kind ?? beforeEnv?.kind ?? "OTHER";
    let change: EnvelopeDiffRow["change"] = "same";
    if (!beforeEnv && afterEnv) change = "added";
    else if (beforeEnv && !afterEnv) change = "removed";
    else if (before !== after) change = "changed";
    rows.push({
      key,
      label,
      kind,
      before,
      after,
      delta: after - before,
      change,
    });
  }

  return rows
    .filter((r) => r.change !== "same")
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

export function summarizeDiff(rows: EnvelopeDiffRow[]) {
  return {
    changed: rows.filter((r) => r.change === "changed").length,
    added: rows.filter((r) => r.change === "added").length,
    removed: rows.filter((r) => r.change === "removed").length,
    totalDelta: rows.reduce((s, r) => s + r.delta, 0),
  };
}
