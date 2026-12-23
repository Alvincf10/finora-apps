import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";

/**
 * Browser session (NextAuth) or ORION service-to-service auth.
 *
 * Orion headers:
 * - x-orion-service-key: must match ORION_SERVICE_KEY
 * - x-orion-user-id: Finora user ObjectId (optional if ORION_DEFAULT_USER_ID set)
 */
/** Service-to-service only. Browser sessions cannot trigger WA scheduler ticks. */
export async function requireOrionService() {
  const h = await headers();
  const serviceKey =
    h.get("x-orion-service-key") ??
    h.get("authorization")?.replace(/^Bearer\s+/i, "")?.trim() ??
    "";
  const expectedKey = (process.env.ORION_SERVICE_KEY ?? "").trim();
  if (!expectedKey || !serviceKey || serviceKey !== expectedKey) {
    throw new Error("UNAUTHORIZED");
  }
  const userId =
    (h.get("x-orion-user-id") ?? "").trim() ||
    (process.env.ORION_DEFAULT_USER_ID ?? "").trim();
  if (!userId) {
    throw new Error("UNAUTHORIZED");
  }
  await connectDB();
  return {
    userId,
    email: "orion@service.local",
    name: "ORION",
    baseCurrency: "IDR" as const,
  };
}

export async function requireUser() {
  const h = await headers();
  const serviceKey =
    h.get("x-orion-service-key") ??
    h.get("authorization")?.replace(/^Bearer\s+/i, "")?.trim() ??
    "";
  const expectedKey = (process.env.ORION_SERVICE_KEY ?? "").trim();

  if (expectedKey && serviceKey && serviceKey === expectedKey) {
    const userId =
      (h.get("x-orion-user-id") ?? "").trim() ||
      (process.env.ORION_DEFAULT_USER_ID ?? "").trim();
    if (!userId) {
      throw new Error("UNAUTHORIZED");
    }
    await connectDB();
    return {
      userId,
      email: "orion@service.local",
      name: "ORION",
      baseCurrency: "IDR" as const,
    };
  }

  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("UNAUTHORIZED");
  }
  await connectDB();
  return {
    userId: session.user.id,
    email: session.user.email ?? "",
    name: session.user.name ?? "",
    baseCurrency: session.user.baseCurrency ?? "IDR",
  };
}
