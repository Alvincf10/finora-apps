import { ok, handleError } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { generateRecommendations } from "@/lib/financial/recommendations";
import { runWithRequestCache } from "@/lib/request-cache";

export async function GET(request: Request) {
  return runWithRequestCache(async () => {
    try {
      const { userId } = await requireUser();
      const { searchParams } = new URL(request.url);
      const now = new Date();
      const year = Number(searchParams.get("year") ?? now.getFullYear());
      const month = Number(searchParams.get("month") ?? now.getMonth() + 1);
      const recommendations = await generateRecommendations(userId, {
        year,
        month,
      });
      return ok(recommendations);
    } catch (error) {
      return handleError(error);
    }
  });
}
