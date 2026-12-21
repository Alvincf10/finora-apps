import { afterEach, describe, expect, it, vi } from "vitest";
import { api, clearApiGetCache, peekApiCache } from "@/lib/client-api";

describe("api client helper", () => {
  afterEach(() => {
    clearApiGetCache();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns data on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ success: true, data: { ok: 1 } }),
      })
    );
    await expect(api<{ ok: number }>("/api/x")).resolves.toEqual({ ok: 1 });
  });

  it("throws error.message on failure payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({
          success: false,
          error: { code: "X", message: "boom" },
        }),
      })
    );
    await expect(api("/api/x")).rejects.toThrow("boom");
  });

  it("keeps the last GET payload so a remount can render immediately", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ success: true, data: { total: 4 } }),
      })
    );
    await api<{ total: number }>("/api/transactions");
    expect(peekApiCache<{ total: number }>("/api/transactions")).toEqual({
      total: 4,
    });
  });

  it("drops cached GETs after a successful write", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ success: true, data: { ok: true } }),
      })
    );
    await api("/api/goals");
    await api("/api/goals", { method: "POST", body: "{}" });
    expect(peekApiCache("/api/goals")).toBeUndefined();
  });
});
