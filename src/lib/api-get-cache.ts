const store = new Map<string, unknown>();

export function peekApiCache<T>(path: string): T | undefined {
  if (!store.has(path)) return undefined;
  return store.get(path) as T;
}

export function writeApiCache(path: string, data: unknown) {
  store.set(path, data);
}

export function clearApiGetCache() {
  store.clear();
}
