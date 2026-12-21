import type { ApiResponse } from "@/types";
import {
  clearApiGetCache,
  peekApiCache,
  writeApiCache,
} from "@/lib/api-get-cache";

export { clearApiGetCache, peekApiCache };

export async function api<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const response = await fetch(path, {
    cache: "no-store",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const json = (await response.json()) as ApiResponse<T>;
  if (!json.success) {
    throw new Error(json.error.message);
  }
  if (method === "GET") writeApiCache(path, json.data);
  else clearApiGetCache();
  return json.data;
}
