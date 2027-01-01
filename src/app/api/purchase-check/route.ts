import { z } from "zod";
import { ok, handleError } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { parsePeriod } from "@/lib/financial/phase2-service";
import { runPurchaseCheck } from "@/lib/financial/decision/purchase-check-service";

const bodySchema = z.object({
  name: z.string().min(1).max(80),
  amount: z.number().int().positive(),
  whenMonths: z.union([z.literal(0), z.literal(1), z.literal(3)]),
  year: z.number().int().optional(),
  month: z.number().int().optional(),
});

/**
 * POST /api/purchase-check — “can I buy this?” projection.
 * Read-only: never writes ledger, goals, or payday allocation.
 */
export async function POST(request: Request) {
  try {
    const { userId } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const params = new URLSearchParams();
    if (body.year != null) params.set("year", String(body.year));
    if (body.month != null) params.set("month", String(body.month));
    const period = await parsePeriod(params, userId);
    const result = await runPurchaseCheck(userId, period, {
      itemName: body.name,
      amount: body.amount,
      whenMonths: body.whenMonths,
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
