import { ok, handleError } from "@/lib/api";
import { requireUser } from "@/lib/session";
import {
  buildPhase2FinancialContext,
  parsePeriod,
} from "@/lib/financial/phase2-service";
import { runWithRequestCache } from "@/lib/request-cache";

export async function GET(request: Request) {
  return runWithRequestCache(async () => {
    try {
      const { userId } = await requireUser();
      const period = await parsePeriod(new URL(request.url).searchParams, userId);
      const context = await buildPhase2FinancialContext(userId, period);
      return ok(context);
    } catch (error) {
      return handleError(error);
    }
  });
}
