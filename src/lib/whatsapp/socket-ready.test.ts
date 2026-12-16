import { describe, expect, it } from "vitest";
import { isWaSocketReadyToSend } from "@/lib/whatsapp/socket-ready";

describe("isWaSocketReadyToSend", () => {
  it("is false before open / during QR", () => {
    expect(isWaSocketReadyToSend(undefined)).toBe(false);
    expect(isWaSocketReadyToSend(null)).toBe(false);
    expect(isWaSocketReadyToSend({})).toBe(false);
    expect(isWaSocketReadyToSend({ user: null })).toBe(false);
    expect(isWaSocketReadyToSend({ user: {} })).toBe(false);
  });

  it("is true only when Baileys user id is present", () => {
    expect(isWaSocketReadyToSend({ user: { id: "62812:1@s.whatsapp.net" } })).toBe(
      true
    );
  });
});
