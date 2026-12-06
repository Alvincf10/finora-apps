/**
 * Integration tests for payday settle — TEST DATABASE ONLY.
 * Run: npm run test:payday-settle
 * Never against production `finora` DB.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { Account } from "@/models/Account";
import { Category } from "@/models/Category";
import { Debt } from "@/models/Debt";
import { FixedCost } from "@/models/FixedCost";
import { PaydayAllocation } from "@/models/PaydayAllocation";
import { Transaction } from "@/models/Transaction";
import { User } from "@/models/User";
import { recordDebtPayment } from "@/lib/financial/record-debt-payment";
import { recordFixedCostPayment } from "@/lib/financial/record-fixed-cost-payment";
import { isInsufficientFundsError } from "@/lib/financial/payday-settle-guard";
import {
  resolvePaydayTargetCycle,
  getPayCycleBounds,
} from "@/lib/financial/pay-cycle-bounds";
import {
  clearPaydaySettleTestCollections,
  connectPaydaySettleTestDb,
  disconnectPaydaySettleTestDb,
} from "@/lib/financial/test-mongo";

describe("payday settle integration (test DB / memory)", () => {
  beforeAll(async () => {
    await connectPaydaySettleTestDb();
    // Memory server uses configured dbName; external URI must also be *_test.
    expect(mongoose.connection.name).toMatch(/test/i);
    expect(mongoose.connection.name.toLowerCase()).not.toBe("finora");
  }, 120_000);

  afterAll(async () => {
    await disconnectPaydaySettleTestDb();
  });

  beforeEach(async () => {
    await clearPaydaySettleTestCollections();
  });

  async function seedUser(paydayDay = 25) {
    const user = await User.create({
      name: "Settle Test",
      email: `settle-${Date.now()}@example.test`,
      passwordHash: "x".repeat(60),
      baseCurrency: "IDR",
      paydayDay,
      monthlySalary: 0,
    });
    return user;
  }

  it("settles debt when funding balance is sufficient", async () => {
    const user = await seedUser();
    const account = await Account.create({
      userId: user._id,
      name: "BCA",
      type: "BANK",
      currency: "IDR",
      initialBalance: 2_000_000,
      currentBalance: 2_000_000,
      isActive: true,
    });
    await Category.create({
      userId: user._id,
      name: "Debt Payment",
      type: "EXPENSE",
      isSystem: true,
      isActive: true,
    });
    const debt = await Debt.create({
      userId: user._id,
      name: "Cicilan",
      kind: "CONSUMER",
      originalAmount: 1_000_000,
      remainingAmount: 1_000_000,
      currency: "IDR",
      status: "ACTIVE",
      plannedPayment: 500_000,
    });

    const result = await recordDebtPayment({
      userId: user._id.toString(),
      debtId: debt._id.toString(),
      accountId: account._id.toString(),
      amount: 500_000,
    });

    expect(result.debtRemaining).toBe(500_000);
    expect(result.fundingBalance).toBe(1_500_000);
    const txs = await Transaction.countDocuments({
      userId: user._id,
      debtId: debt._id,
    });
    expect(txs).toBe(1);
  });

  it("hard-stops when funding balance is insufficient", async () => {
    const user = await seedUser();
    const account = await Account.create({
      userId: user._id,
      name: "BCA",
      type: "BANK",
      currency: "IDR",
      initialBalance: 100_000,
      currentBalance: 100_000,
      isActive: true,
    });
    const debt = await Debt.create({
      userId: user._id,
      name: "Cicilan",
      kind: "CONSUMER",
      originalAmount: 1_000_000,
      remainingAmount: 1_000_000,
      currency: "IDR",
      status: "ACTIVE",
    });

    await expect(
      recordDebtPayment({
        userId: user._id.toString(),
        debtId: debt._id.toString(),
        accountId: account._id.toString(),
        amount: 500_000,
      })
    ).rejects.toSatisfy((err: unknown) => isInsufficientFundsError(err));

    expect(await Transaction.countDocuments({ userId: user._id })).toBe(0);
    const fresh = await Account.findById(account._id).lean();
    expect(fresh?.currentBalance).toBe(100_000);
  });

  it("hard-stops when balance drops after envelope was planned", async () => {
    const user = await seedUser();
    const account = await Account.create({
      userId: user._id,
      name: "BCA",
      type: "BANK",
      currency: "IDR",
      initialBalance: 1_000_000,
      currentBalance: 1_000_000,
      isActive: true,
    });
    await Category.create({
      userId: user._id,
      name: "Food",
      type: "EXPENSE",
      isSystem: false,
      isActive: true,
    });
    const food = await Category.findOne({ userId: user._id, name: "Food" });
    const debt = await Debt.create({
      userId: user._id,
      name: "Cicilan",
      kind: "CONSUMER",
      originalAmount: 800_000,
      remainingAmount: 800_000,
      currency: "IDR",
      status: "ACTIVE",
    });

    // Envelope planned at 800k while balance was 1jt — then spend drains cash.
    await Transaction.create({
      userId: user._id,
      accountId: account._id,
      type: "EXPENSE",
      amount: 700_000,
      currency: "IDR",
      categoryId: food!._id,
      description: "Belanja mendadak",
      date: new Date(),
    });
    account.currentBalance = 300_000;
    await account.save();

    await expect(
      recordDebtPayment({
        userId: user._id.toString(),
        debtId: debt._id.toString(),
        accountId: account._id.toString(),
        amount: 800_000,
      })
    ).rejects.toSatisfy((err: unknown) => isInsufficientFundsError(err));

    expect(
      await Transaction.countDocuments({ userId: user._id, debtId: debt._id })
    ).toBe(0);
  });

  it("FIXED settle uses Payday target cycle (next mid-cycle), not bare current", async () => {
    const user = await seedUser(25);
    const midCycle = new Date(2026, 10, 15, 12); // 15 Nov 2026 — mid Oct→Nov cycle
    const auto = resolvePaydayTargetCycle(25, midCycle, "auto");
    const currentOnly = getPayCycleBounds(25, midCycle);
    expect(auto.target).toBe("next");
    expect(auto.cycle.start.getTime()).not.toBe(currentOnly.start.getTime());

    const reserve = await Account.create({
      userId: user._id,
      name: "ATM Fixed cost",
      type: "BANK",
      currency: "IDR",
      initialBalance: 500_000,
      currentBalance: 500_000,
      isActive: true,
    });
    await Category.create({
      userId: user._id,
      name: "Bills",
      type: "EXPENSE",
      isSystem: true,
      isActive: true,
    });
    const cost = await FixedCost.create({
      userId: user._id,
      name: "Netflix",
      amount: 150_000,
      currency: "IDR",
      dueDay: 20,
      isActive: true,
    });

    const payment = await recordFixedCostPayment({
      userId: user._id.toString(),
      fixedCostId: cost._id.toString(),
      accountId: reserve._id.toString(),
      amount: 150_000,
      target: "next",
      now: midCycle,
      date: midCycle,
    });

    expect(payment.alreadyPaidThisCycle).toBe(false);
    expect(payment.fundingBalance).toBe(350_000);

    // Idempotency keyed to next-cycle window — re-settle same target is no-op.
    const again = await recordFixedCostPayment({
      userId: user._id.toString(),
      fixedCostId: cost._id.toString(),
      accountId: reserve._id.toString(),
      amount: 150_000,
      target: "next",
      now: midCycle,
      date: midCycle,
    });
    expect(again.alreadyPaidThisCycle).toBe(true);
    expect(again.transactionId).toBe(payment.transactionId);
  });

  it("allows re-pay when allocation points at a deleted fixed-cost transaction", async () => {
    const user = await seedUser(25);
    const now = new Date(2026, 11, 1, 12); // 1 Dec 2026 — current cycle
    const cycle = getPayCycleBounds(25, now);

    const reserve = await Account.create({
      userId: user._id,
      name: "ATM Fixed cost",
      type: "BANK",
      currency: "IDR",
      initialBalance: 500_000,
      currentBalance: 500_000,
      isActive: true,
    });
    await Category.create({
      userId: user._id,
      name: "Bills",
      type: "EXPENSE",
      isSystem: true,
      isActive: true,
    });
    const cost = await FixedCost.create({
      userId: user._id,
      name: "Cursor",
      amount: 379_000,
      currency: "IDR",
      dueDay: 30,
      isActive: true,
    });

    const missingTxId = new mongoose.Types.ObjectId();
    await PaydayAllocation.create({
      userId: user._id,
      cycleStart: cycle.start,
      cycleEnd: cycle.end,
      currency: "IDR",
      salary: 0,
      startingCash: 0,
      status: "ACTIVE",
      envelopes: [
        {
          key: `fixed:${cost._id.toString()}`,
          label: "Cursor",
          amount: 379_000,
          source: "AUTO",
          kind: "FIXED",
          linkedFixedCostId: cost._id,
          paid: true,
          paidAt: now,
          paymentTransactionId: missingTxId,
        },
      ],
    });

    const payment = await recordFixedCostPayment({
      userId: user._id.toString(),
      fixedCostId: cost._id.toString(),
      accountId: reserve._id.toString(),
      amount: 379_000,
      target: "current",
      now,
      date: now,
    });

    expect(payment.alreadyPaidThisCycle).toBe(false);
    expect(payment.transactionId).not.toBe(missingTxId.toString());
    expect(payment.fundingBalance).toBe(121_000);

    const healed = await PaydayAllocation.findOne({
      userId: user._id,
      cycleStart: cycle.start,
    }).lean();
    const env = healed?.envelopes.find(
      (e: { key: string }) => e.key === `fixed:${cost._id.toString()}`
    );
    expect(env?.paid).toBe(true);
    expect(String(env?.paymentTransactionId)).toBe(payment.transactionId);
  });

  it("does not use claimed/allocated as settle amount — posts envelope pay amount only", async () => {
    const user = await seedUser();
    const account = await Account.create({
      userId: user._id,
      name: "BCA",
      type: "BANK",
      currency: "IDR",
      initialBalance: 5_000_000,
      currentBalance: 5_000_000,
      isActive: true,
    });
    await Category.create({
      userId: user._id,
      name: "Debt Payment",
      type: "EXPENSE",
      isSystem: true,
      isActive: true,
    });
    const debt = await Debt.create({
      userId: user._id,
      name: "Cicilan",
      kind: "CONSUMER",
      originalAmount: 2_000_000,
      remainingAmount: 2_000_000,
      currency: "IDR",
      status: "ACTIVE",
    });

    // Claimed payday total might be 9jt; settle must post only the envelope 400k.
    const claimedCashMisleading = 9_000_000;
    const envelopePay = 400_000;
    expect(envelopePay).toBeLessThan(claimedCashMisleading);

    const result = await recordDebtPayment({
      userId: user._id.toString(),
      debtId: debt._id.toString(),
      accountId: account._id.toString(),
      amount: envelopePay,
    });

    const tx = await Transaction.findById(result.transactionId).lean();
    expect(tx?.amount).toBe(envelopePay);
    expect(tx?.amount).not.toBe(claimedCashMisleading);
  });
});
