import { describe, expect, it } from "vitest";
import { diffEnvelopes, summarizeDiff } from "./allocation-diff";
import type { PaydayEnvelope } from "./types";

function env(
  partial: Partial<PaydayEnvelope> & Pick<PaydayEnvelope, "key" | "amount">
): PaydayEnvelope {
  return {
    label: partial.label ?? partial.key,
    source: "MANUAL",
    kind: partial.kind ?? "OTHER",
    ...partial,
  };
}

describe("diffEnvelopes", () => {
  it("detects amount changes, adds, and removes", () => {
    const current = [
      env({ key: "a", amount: 100, kind: "DEBT", label: "A" }),
      env({ key: "b", amount: 200, kind: "FIXED", label: "B" }),
    ];
    const suggested = [
      env({ key: "a", amount: 150, kind: "DEBT", label: "A" }),
      env({ key: "c", amount: 50, kind: "GOALS", label: "C" }),
    ];
    const rows = diffEnvelopes(current, suggested);
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.key === "a")?.change).toBe("changed");
    expect(rows.find((r) => r.key === "b")?.change).toBe("removed");
    expect(rows.find((r) => r.key === "c")?.change).toBe("added");
    const summary = summarizeDiff(rows);
    expect(summary.changed).toBe(1);
    expect(summary.added).toBe(1);
    expect(summary.removed).toBe(1);
  });

  it("ignores unchanged envelopes", () => {
    const current = [env({ key: "a", amount: 100 })];
    const suggested = [env({ key: "a", amount: 100 })];
    expect(diffEnvelopes(current, suggested)).toEqual([]);
  });
});
