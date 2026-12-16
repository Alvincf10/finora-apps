/**
 * Baileys only sets sock.user after connection === "open".
 * Sending before that throws (e.g. reading 'id' of undefined) and must not
 * mark outbound rows as failed.
 */
export function isWaSocketReadyToSend(sock: {
  user?: { id?: string | null } | null;
} | null | undefined): boolean {
  return Boolean(sock?.user?.id);
}
