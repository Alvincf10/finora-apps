import { afterEach, describe, expect, it } from "vitest";
import {
  clearApiGetCache,
  peekApiCache,
  writeApiCache,
} from "@/lib/api-get-cache";

describe("api GET cache", () => {
  afterEach(() => {
    clearApiGetCache();
  });

  it("returns the last successful payload for the same path", () => {
    writeApiCache("/api/goals", [{ _id: "g1", currentAmount: 630_000 }]);
    expect(peekApiCache("/api/goals")).toEqual([
      { _id: "g1", currentAmount: 630_000 },
    ]);
  });

  it("clears cached reads after a write so the next visit refetches", () => {
    writeApiCache("/api/transactions?limit=50", { total: 4 });
    clearApiGetCache();
    expect(peekApiCache("/api/transactions?limit=50")).toBeUndefined();
  });
});
