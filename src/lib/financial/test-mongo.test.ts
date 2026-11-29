import { describe, expect, it } from "vitest";
import {
  PAYDAY_SETTLE_TEST_DB,
  toSafeTestMongoUri,
} from "@/lib/financial/test-mongo";

describe("toSafeTestMongoUri", () => {
  it("rewrites db name to the payday settle test DB", () => {
    const out = toSafeTestMongoUri(
      "mongodb://user:pass@127.0.0.1:27017/finora?authSource=finora"
    );
    expect(out).toContain(`/${PAYDAY_SETTLE_TEST_DB}`);
    expect(out).toContain("authSource=finora");
    expect(out).not.toMatch(/\/finora(\?|$)/);
  });

  it("refuses non-test db names", () => {
    expect(() => toSafeTestMongoUri("mongodb://127.0.0.1:27017/finora", "finora")).toThrow(
      /forbidden|test/i
    );
  });
});
