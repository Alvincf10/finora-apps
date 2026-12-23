import { ok, handleError } from "@/lib/api";
import { requireOrionService } from "@/lib/session";
import { runGatewaySchedulerTick } from "@/lib/whatsapp/gateway-scheduler";

/**
 * ORION WhatsApp gateway tick: enqueue Sunday weekly / 08:00 fixed-cost
 * reminders, then claim pending Finora outbound for Baileys send.
 */
export async function POST() {
  try {
    await requireOrionService();
    const result = await runGatewaySchedulerTick();
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
