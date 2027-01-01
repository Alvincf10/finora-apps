import { describe, expect, it } from "vitest";
import { PRIMARY_TAB_PREFETCH_PATHS } from "@/lib/use-api";

describe("PRIMARY_TAB_PREFETCH_PATHS", () => {
  it("warms only the first-load tab APIs", () => {
    expect([...PRIMARY_TAB_PREFETCH_PATHS]).toEqual([
      "/api/dashboard?scope=core",
      "/api/action-center",
      "/api/transactions?limit=50&skip=0",
    ]);
  });

  it("does not prefetch heavy planning or insight APIs on shell mount", () => {
    const joined = PRIMARY_TAB_PREFETCH_PATHS.join(" ");
    expect(joined).not.toMatch(
      /insights|analytics|simulate|payday|goals|debts|accounts|categories|settings/
    );
  });
});
