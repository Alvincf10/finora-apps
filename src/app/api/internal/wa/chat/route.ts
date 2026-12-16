import { ok, handleError } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { handleFinoraBridgeChat } from "@/lib/whatsapp/bridge-chat";

/**
 * ORION WhatsApp gateway → Finora domain.
 * Auth: x-orion-service-key (+ optional x-orion-user-id).
 */
export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = (await request.json().catch(() => ({}))) as {
      text?: string;
      message?: string;
    };
    const text = String(body.text ?? body.message ?? "").trim();
    if (!text) {
      return ok({ handled: false, reply: null, kind: "none" });
    }

    const result = await handleFinoraBridgeChat(userId, text);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
