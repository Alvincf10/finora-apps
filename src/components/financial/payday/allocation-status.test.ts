import { describe, expect, it } from "vitest";
import {
  canActivateAllocation,
  resolveAllocationStatus,
} from "./allocation-status";

describe("resolveAllocationStatus", () => {
  it("flags insufficient funds from shortfall", () => {
    expect(
      resolveAllocationStatus({ cashShortfall: 100, remaining: -100 })
    ).toBe("insufficient_funds");
  });

  it("detects fully / under / over allocated", () => {
    expect(
      resolveAllocationStatus({ cashShortfall: 0, remaining: 0 })
    ).toBe("fully_allocated");
    expect(
      resolveAllocationStatus({ cashShortfall: 0, remaining: 50 })
    ).toBe("under_allocated");
    expect(
      resolveAllocationStatus({ cashShortfall: 0, remaining: -10 })
    ).toBe("over_allocated");
  });
});

describe("canActivateAllocation", () => {
  it("blocks activation when shortfall exists", () => {
    expect(canActivateAllocation(1)).toBe(false);
    expect(canActivateAllocation(0)).toBe(true);
  });
});
