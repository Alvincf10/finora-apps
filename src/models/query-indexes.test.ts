import { describe, expect, it } from "vitest";
import type { IndexDefinition } from "mongoose";
import { Transaction } from "@/models/Transaction";
import { DebtPayment } from "@/models/DebtPayment";

function indexKeys(model: {
  schema: { indexes: () => Array<[IndexDefinition, unknown]> };
}) {
  return model.schema.indexes().map(([fields]) => fields);
}

describe("query indexes for hot loaders", () => {
  it("covers account and goal transaction lookups", () => {
    const keys = indexKeys(Transaction);
    expect(keys).toContainEqual({ accountId: 1, date: -1 });
    expect(keys).toContainEqual({ userId: 1, goalId: 1, type: 1 });
  });

  it("covers debt payment range and per-debt history lookups", () => {
    const keys = indexKeys(DebtPayment);
    expect(keys).toContainEqual({ userId: 1, date: -1 });
    expect(keys).toContainEqual({ userId: 1, debtId: 1, date: -1 });
  });
});
