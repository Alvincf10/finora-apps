import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  FROM_ME_COMMAND_MAX_BODY,
  isBotReplyText,
  shouldIgnoreWaEcho,
  wouldEchoLoopAsWeeklyReport,
} from "@/lib/whatsapp/echo-guard";

describe("isBotReplyText", () => {
  it("detects bot signature prefixes", () => {
    expect(isBotReplyText("Vira · saldo")).toBe(true);
    expect(isBotReplyText("OK · done")).toBe(true);
    expect(isBotReplyText("Finora · app")).toBe(true);
    expect(isBotReplyText("finora makan")).toBe(false);
  });
});

describe("shouldIgnoreWaEcho (natural / empty prefix)", () => {
  const saved = process.env.WA_PREFIX;

  beforeEach(() => {
    process.env.WA_PREFIX = "";
  });

  afterEach(() => {
    if (saved === undefined) delete process.env.WA_PREFIX;
    else process.env.WA_PREFIX = saved;
  });

  it("ignores empty and bot replies", () => {
    expect(shouldIgnoreWaEcho("  ", false)).toBe(true);
    expect(shouldIgnoreWaEcho("Vira · report", false)).toBe(true);
  });

  it("passes normal inbound money commands", () => {
    expect(shouldIgnoreWaEcho("beli makan 15k", false)).toBe(false);
  });

  it("ignores fromMe chatter but allows money / query commands", () => {
    expect(shouldIgnoreWaEcho("hello", true)).toBe(true);
    expect(shouldIgnoreWaEcho("beli makan 15k", true)).toBe(false);
    expect(shouldIgnoreWaEcho("report minggu", true)).toBe(false);
    expect(
      shouldIgnoreWaEcho("x".repeat(FROM_ME_COMMAND_MAX_BODY + 1), true)
    ).toBe(true);
  });
});

describe("shouldIgnoreWaEcho (prefixed mode)", () => {
  const saved = process.env.WA_PREFIX;

  beforeEach(() => {
    process.env.WA_PREFIX = "finora";
  });

  afterEach(() => {
    if (saved === undefined) delete process.env.WA_PREFIX;
    else process.env.WA_PREFIX = saved;
  });

  it("ignores fromMe without prefix or with long body", () => {
    expect(shouldIgnoreWaEcho("hello", true)).toBe(true);
    expect(
      shouldIgnoreWaEcho(
        `finora ${"x".repeat(FROM_ME_COMMAND_MAX_BODY + 1)}`,
        true
      )
    ).toBe(true);
  });

  it("allows short prefixed fromMe commands", () => {
    expect(shouldIgnoreWaEcho("finora report minggu", true)).toBe(false);
  });
});

describe("wouldEchoLoopAsWeeklyReport", () => {
  const saved = process.env.WA_PREFIX;

  afterEach(() => {
    if (saved === undefined) delete process.env.WA_PREFIX;
    else process.env.WA_PREFIX = saved;
  });

  it("is false for bot-safe bodies", () => {
    expect(
      wouldEchoLoopAsWeeklyReport("Vira · Report minggu 01/11–07/11/2026")
    ).toBe(false);
  });

  it("is true when fromMe would parse as weekly report command", () => {
    process.env.WA_PREFIX = "finora";
    expect(wouldEchoLoopAsWeeklyReport("finora report minggu")).toBe(true);
    expect(wouldEchoLoopAsWeeklyReport("finora mingguan")).toBe(true);

    process.env.WA_PREFIX = "";
    expect(wouldEchoLoopAsWeeklyReport("report minggu")).toBe(true);
  });

  it("is false for unrelated short commands", () => {
    process.env.WA_PREFIX = "finora";
    expect(wouldEchoLoopAsWeeklyReport("finora saldo")).toBe(false);
  });
});
