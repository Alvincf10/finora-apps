import { beforeEach, describe, expect, it, vi } from "vitest";

const sessionFind = vi.fn();
const sessionFindOneAndUpdate = vi.fn();
const sessionUpdateOne = vi.fn();
const outboundFindOneAndUpdate = vi.fn();
const outboundUpdateOne = vi.fn();
const enqueueWeeklyReport = vi.fn();
const enqueueFixedCostDueReminder = vi.fn();
const markOutboundSent = vi.fn();
const markOutboundFailed = vi.fn();

vi.mock("@/models/WhatsAppSession", () => ({
  WhatsAppSession: {
    find: (...args: unknown[]) => sessionFind(...args),
    findOneAndUpdate: (...args: unknown[]) => sessionFindOneAndUpdate(...args),
    updateOne: (...args: unknown[]) => sessionUpdateOne(...args),
  },
}));

vi.mock("@/models/WhatsAppOutbound", () => ({
  WhatsAppOutbound: {
    findOneAndUpdate: (...args: unknown[]) => outboundFindOneAndUpdate(...args),
    updateOne: (...args: unknown[]) => outboundUpdateOne(...args),
  },
}));

vi.mock("@/lib/whatsapp/outbound", () => ({
  enqueueWeeklyReport: (...args: unknown[]) => enqueueWeeklyReport(...args),
  enqueueFixedCostDueReminder: (...args: unknown[]) =>
    enqueueFixedCostDueReminder(...args),
}));

vi.mock("@/lib/whatsapp/outbound-flush", () => ({
  markOutboundSent: (...args: unknown[]) => markOutboundSent(...args),
  markOutboundFailed: (...args: unknown[]) => markOutboundFailed(...args),
}));

import {
  ackOutbound,
  claimPendingOutbound,
  runGatewaySchedulerTick,
} from "./gateway-scheduler";

describe("gateway scheduler tick", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionFind.mockResolvedValue([]);
    outboundFindOneAndUpdate.mockResolvedValue(null);
    enqueueWeeklyReport.mockResolvedValue({ id: "w1" });
    enqueueFixedCostDueReminder.mockResolvedValue(null);
  });

  it("does not require Vira Baileys connected/running flags", async () => {
    // Sunday 20:00 WIB = 13:00 UTC
    const sundayEvening = new Date(Date.UTC(2026, 10, 8, 13, 0, 0));
    sessionFind.mockResolvedValueOnce([
      {
        userId: "user-1",
        allowedFrom: "6281285922587",
        lastWeeklyReportWeekKey: "2026-11-02",
      },
    ]);
    sessionFindOneAndUpdate.mockResolvedValue({
      lastWeeklyReportWeekKey: "2026-11-02",
    });

    const result = await runGatewaySchedulerTick(sundayEvening);

    expect(sessionFind).toHaveBeenCalledWith(
      expect.not.objectContaining({ status: "connected" })
    );
    expect(sessionFind.mock.calls[0]?.[0]).not.toHaveProperty("desiredState");
    expect(sessionFind.mock.calls[0]?.[0]).not.toHaveProperty("status");
    expect(enqueueWeeklyReport).toHaveBeenCalledWith("user-1", {
      weekOffset: 0,
      kind: "WEEKLY_REPORT",
    });
    expect(result.weeklyQueued).toBe(1);
  });

  it("skips weekly enqueue outside Sunday evening window", async () => {
    const monday = new Date(Date.UTC(2026, 10, 9, 13, 0, 0));
    const result = await runGatewaySchedulerTick(monday);
    expect(enqueueWeeklyReport).not.toHaveBeenCalled();
    expect(result.weeklyQueued).toBe(0);
  });
});

describe("claim + ack outbound (spam-safe)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("claims pending rows without rewriting kind/body", async () => {
    outboundFindOneAndUpdate
      .mockResolvedValueOnce({
        _id: "out-1",
        toPhone: "6281285922587",
        body: "Vira · Report minggu 21/12–27/12/2026\nPengeluaran: Rp 1",
        kind: "WEEKLY_REPORT",
      })
      .mockResolvedValueOnce(null);

    const claimed = await claimPendingOutbound(new Date("2026-12-27T13:00:00Z"));
    expect(claimed).toHaveLength(1);
    expect(claimed[0]?.kind).toBe("WEEKLY_REPORT");
    const [, update] = outboundFindOneAndUpdate.mock.calls[0]!;
    expect(update).toEqual({ $set: { claimedAt: new Date("2026-12-27T13:00:00Z") } });
    expect(JSON.stringify(update)).not.toContain("kind");
    expect(JSON.stringify(update)).not.toContain("body");
  });

  it("ack sent uses markOutboundSent (updateOne status only)", async () => {
    await ackOutbound({ id: "out-1", status: "sent" });
    expect(markOutboundSent).toHaveBeenCalledTimes(1);
    expect(outboundUpdateOne).not.toHaveBeenCalled();
  });

  it("retry clears claim and leaves status pending", async () => {
    await ackOutbound({ id: "out-1", status: "retry" });
    expect(outboundUpdateOne).toHaveBeenCalledWith(
      { _id: "out-1", status: "pending" },
      { $set: { claimedAt: null } }
    );
    expect(markOutboundSent).not.toHaveBeenCalled();
    expect(markOutboundFailed).not.toHaveBeenCalled();
  });
});
