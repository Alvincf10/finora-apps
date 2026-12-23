import { ok, fail, handleError } from "@/lib/api";
import { requireOrionService } from "@/lib/session";
import { ackOutbound } from "@/lib/whatsapp/gateway-scheduler";

/**
 * ORION marks a claimed Finora outbound as sent / failed / retry.
 * Status updates use updateOne $set only — never document.save().
 */
export async function POST(request: Request) {
  try {
    await requireOrionService();
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      status?: string;
      error?: string;
    };
    const id = String(body.id ?? "").trim();
    const status = String(body.status ?? "").trim();
    if (!id) {
      return fail("INVALID_REQUEST", "id is required", 400);
    }
    if (status !== "sent" && status !== "failed" && status !== "retry") {
      return fail("INVALID_REQUEST", "status must be sent, failed, or retry", 400);
    }
    await ackOutbound({
      id,
      status,
      error: typeof body.error === "string" ? body.error : undefined,
    });
    return ok({ id, status });
  } catch (error) {
    return handleError(error);
  }
}
