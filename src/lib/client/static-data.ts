const resolvedCache = new Map<string, unknown>();
const inFlightCache = new Map<string, Promise<unknown>>();

export function getCachedStaticJson<T>(path: string): T | null {
  return resolvedCache.has(path) ? (resolvedCache.get(path) as T) : null;
}

/**
 * Fetches and caches a static JSON file under `/data/*` once per browser session,
 * deduplicating concurrent in-flight requests for the same path.
 */
export async function loadStaticJsonOnce<T>(path: string): Promise<T> {
  if (resolvedCache.has(path)) {
    return resolvedCache.get(path) as T;
  }

  let promise = inFlightCache.get(path) as Promise<T> | undefined;
  if (!promise) {
    promise = fetch(path, {
      method: "GET",
      cache: "default",
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch ${path} (HTTP ${res.status})`);
        }
        const data = (await res.json()) as T;
        resolvedCache.set(path, data);
        return data;
      })
      .finally(() => {
        inFlightCache.delete(path);
      });
    inFlightCache.set(path, promise);
  }

  return promise;
}
