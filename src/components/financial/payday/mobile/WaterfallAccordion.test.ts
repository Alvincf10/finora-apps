import { describe, expect, it } from "vitest";
import { defaultWaterfallOpenState } from "./WaterfallAccordion";

describe("defaultWaterfallOpenState", () => {
  it("collapses most groups on mobile", () => {
    const state = defaultWaterfallOpenState(true);
    expect(state.debts).toBe(true);
    expect(state.fixed).toBe(false);
    expect(state.goals).toBe(false);
    expect(state.buffer).toBe(false);
    expect(state.fun).toBe(false);
  });

  it("keeps scanning groups open on desktop", () => {
    const state = defaultWaterfallOpenState(false);
    expect(state.debts).toBe(true);
    expect(state.fixed).toBe(true);
    expect(state.goals).toBe(true);
    expect(state.buffer).toBe(true);
    expect(state.fun).toBe(true);
  });
});
