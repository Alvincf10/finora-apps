import { describe, expect, it } from "vitest";
import { parseAmountSearchQuery } from "@/lib/financial/transaction-summary";

describe("parseAmountSearchQuery", () => {
  it("parses plain and dotted IDR amounts", () => {
    expect(parseAmountSearchQuery("15000")).toBe(15_000);
    expect(parseAmountSearchQuery("15.000")).toBe(15_000);
  });

  it("parses rb / k / jt suffixes", () => {
    expect(parseAmountSearchQuery("15rb")).toBe(15_000);
    expect(parseAmountSearchQuery("15k")).toBe(15_000);
    expect(parseAmountSearchQuery("1.5jt")).toBe(1_500_000);
  });

  it("rejects description-like queries", () => {
    expect(parseAmountSearchQuery("beli makan")).toBeNull();
    expect(parseAmountSearchQuery("makan 15rb")).toBeNull();
  });
});
