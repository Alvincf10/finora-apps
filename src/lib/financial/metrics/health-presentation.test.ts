import { describe, expect, it } from "vitest";
import { deriveHealthPresentation } from "@/lib/financial/metrics/health-presentation";

const base = {
  emergencyCoverageMonths: 6,
  debtRatio: 15,
  netCashFlow: 1_000_000,
  shortfallCount: 0,
  liquidAssets: 10_000_000,
};

describe("deriveHealthPresentation", () => {
  it("returns STABLE when coverage and debt look healthy", () => {
    expect(deriveHealthPresentation(base).status).toBe("STABLE");
  });

  it("returns TIGHT when coverage is under 6 months", () => {
    expect(
      deriveHealthPresentation({ ...base, emergencyCoverageMonths: 4 }).status
    ).toBe("TIGHT");
  });

  it("returns AT_RISK when net cash flow is negative", () => {
    expect(
      deriveHealthPresentation({ ...base, netCashFlow: -100_000 }).status
    ).toBe("AT_RISK");
  });

  it("returns CRITICAL when forecast has shortfalls", () => {
    expect(
      deriveHealthPresentation({ ...base, shortfallCount: 2 }).status
    ).toBe("CRITICAL");
  });

  it("does not expose a numeric health score field", () => {
    const result = deriveHealthPresentation(base);
    expect(result).toEqual(
      expect.objectContaining({
        status: expect.any(String),
        gaugeFill: expect.any(Number),
      })
    );
    expect(result).not.toHaveProperty("score");
  });
});
