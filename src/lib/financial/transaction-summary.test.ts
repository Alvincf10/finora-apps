import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import {
  buildTransactionListFilter,
  castTransactionFilter,
  parseAmountSearchQuery,
} from "@/lib/financial/transaction-summary";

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

describe("castTransactionFilter", () => {
  it("casts string ids so aggregate matches the same rows as find", () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const accountId = new mongoose.Types.ObjectId().toString();
    const filter = buildTransactionListFilter({
      userId,
      accountId,
      from: "2026-11-25",
      to: "2026-12-24",
    });

    const casted = castTransactionFilter(filter);

    expect(casted.userId).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(String(casted.userId)).toBe(userId);
    expect(casted.accountId).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(String(casted.accountId)).toBe(accountId);
  });
});
