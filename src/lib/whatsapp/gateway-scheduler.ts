import { WhatsAppOutbound } from "@/models/WhatsAppOutbound";
import { WhatsAppSession } from "@/models/WhatsAppSession";
import {
  isFixedCostReminderCronWindow,
  fixedCostReminderDayKey,
} from "@/lib/financial/fixed-cost-reminders";
import {
  isWeeklyReportCronWindow,
  weeklyReportWeekKey,
} from "@/lib/financial/weekly-review";
import {
  enqueueFixedCostDueReminder,
  enqueueWeeklyReport,
} from "@/lib/whatsapp/outbound";
import {
  markOutboundFailed,
  markOutboundSent,
} from "@/lib/whatsapp/outbound-flush";

const CLAIM_STALE_MS = 3 * 60 * 1000;
const CLAIM_LIMIT = 5;

export type ClaimedOutbound = {
  id: string;
  toPhone: string;
  body: string;
  kind: string;
};

function digitsOnly(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

async function enqueueScheduledWeekly(now: Date) {
  if (!isWeeklyReportCronWindow(now)) return { queued: 0, weekKey: null as string | null };
  const weekKey = weeklyReportWeekKey(now);
  const sessions = await WhatsAppSession.find({
    weeklyReportEnabled: { $ne: false },
    lastWeeklyReportWeekKey: { $ne: weekKey },
  });

  let queued = 0;
  for (const session of sessions) {
    const userId = String(session.userId);
    if (!digitsOnly(session.allowedFrom)) continue;

    const locked = await WhatsAppSession.findOneAndUpdate(
      {
        userId: session.userId,
        lastWeeklyReportWeekKey: { $ne: weekKey },
      },
      { $set: { lastWeeklyReportWeekKey: weekKey } }
    );
    if (!locked) continue;

    try {
      await enqueueWeeklyReport(userId, {
        weekOffset: 0,
        kind: "WEEKLY_REPORT",
      });
      queued += 1;
    } catch (error) {
      await WhatsAppSession.updateOne(
        { userId: session.userId, lastWeeklyReportWeekKey: weekKey },
        { $set: { lastWeeklyReportWeekKey: locked.lastWeeklyReportWeekKey ?? null } }
      );
      throw error;
    }
  }
  return { queued, weekKey };
}

async function enqueueScheduledFixedCosts(now: Date) {
  if (!isFixedCostReminderCronWindow(now)) {
    return { queued: 0, dayKey: null as string | null };
  }
  const dayKey = fixedCostReminderDayKey(now);
  const sessions = await WhatsAppSession.find({
    fixedCostReminderEnabled: { $ne: false },
    lastFixedCostReminderDayKey: { $ne: dayKey },
  });

  let queued = 0;
  for (const session of sessions) {
    const userId = String(session.userId);
    if (!digitsOnly(session.allowedFrom)) continue;

    const locked = await WhatsAppSession.findOneAndUpdate(
      {
        userId: session.userId,
        lastFixedCostReminderDayKey: { $ne: dayKey },
      },
      { $set: { lastFixedCostReminderDayKey: dayKey } }
    );
    if (!locked) continue;

    try {
      const result = await enqueueFixedCostDueReminder(userId, now);
      if (result) queued += 1;
    } catch (error) {
      await WhatsAppSession.updateOne(
        { userId: session.userId, lastFixedCostReminderDayKey: dayKey },
        {
          $set: {
            lastFixedCostReminderDayKey:
              locked.lastFixedCostReminderDayKey ?? null,
          },
        }
      );
      throw error;
    }
  }
  return { queued, dayKey };
}

export async function claimPendingOutbound(
  now = new Date(),
  limit = CLAIM_LIMIT
): Promise<ClaimedOutbound[]> {
  const staleBefore = new Date(now.getTime() - CLAIM_STALE_MS);
  const claimed: ClaimedOutbound[] = [];

  for (let i = 0; i < limit; i++) {
    const doc = await WhatsAppOutbound.findOneAndUpdate(
      {
        status: "pending",
        $or: [
          { claimedAt: null },
          { claimedAt: { $exists: false } },
          { claimedAt: { $lte: staleBefore } },
        ],
      },
      { $set: { claimedAt: now } },
      { sort: { createdAt: 1 }, new: true }
    );
    if (!doc) break;

    const toPhone = digitsOnly(doc.toPhone);
    if (!toPhone) {
      await markOutboundFailed(WhatsAppOutbound, doc._id, "invalid toPhone");
      continue;
    }
    claimed.push({
      id: String(doc._id),
      toPhone,
      body: String(doc.body ?? ""),
      kind: String(doc.kind ?? "MANUAL"),
    });
  }

  return claimed;
}

export async function ackOutbound(input: {
  id: string;
  status: "sent" | "failed" | "retry";
  error?: string;
}) {
  if (input.status === "sent") {
    await markOutboundSent(WhatsAppOutbound, input.id);
    return;
  }
  if (input.status === "failed") {
    await markOutboundFailed(
      WhatsAppOutbound,
      input.id,
      input.error ?? "send failed"
    );
    return;
  }
  await WhatsAppOutbound.updateOne(
    { _id: input.id, status: "pending" },
    { $set: { claimedAt: null } }
  );
}

/** Enqueue due Finora WA alerts, then claim pending rows for ORION to send. */
export async function runGatewaySchedulerTick(now = new Date()) {
  const weekly = await enqueueScheduledWeekly(now);
  const fixedCost = await enqueueScheduledFixedCosts(now);
  const pending = await claimPendingOutbound(now);
  return {
    weeklyQueued: weekly.queued,
    weekKey: weekly.weekKey,
    fixedCostQueued: fixedCost.queued,
    dayKey: fixedCost.dayKey,
    pending,
  };
}
