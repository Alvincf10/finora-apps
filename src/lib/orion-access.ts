type AccessPayload = {
  event: "login.success" | "login.fail" | "logout";
  actor: string;
  ip?: string | null;
  userAgent?: string | null;
  reason?: string | null;
};

export async function reportOrionAccess(payload: AccessPayload) {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) return;
  const key = process.env.ORION_INTERNAL_SERVICE_KEY?.trim();
  if (!key) return;

  const url =
    process.env.ORION_ACCESS_INGEST_URL?.trim() ||
    "http://127.0.0.1:3020/api/v1/access/internal";

  try {
    await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-orion-service-key": key,
      },
      body: JSON.stringify({
        source: "finora",
        event: payload.event,
        actor: payload.actor,
        ip: payload.ip ?? undefined,
        userAgent: payload.userAgent ?? undefined,
        reason: payload.reason ?? undefined,
        occurredAt: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    // Login must stay available if ORION ingest is down.
  }
}
