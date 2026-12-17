const CACHE_PREFIX = 'hb_cache_';
const DEFAULT_MAX_AGE_MS = 15 * 60 * 1000;

/**
 * Stale-while-revalidate fetch backed by localStorage.
 * Renders valid cached data synchronously if present, then revalidates via fetcher().
 */
export async function cachedFetch(key, fetcher, onData, { maxAgeMs = DEFAULT_MAX_AGE_MS } = {}) {
  const storageKey = `${CACHE_PREFIX}${key}`;
  let hasCachedData = false;
  let cachedData;
  let cachedJson = null;

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      const isValidShape =
        parsed &&
        typeof parsed === 'object' &&
        'data' in parsed &&
        typeof parsed.ts === 'number' &&
        Number.isFinite(parsed.ts);

      if (!isValidShape || Date.now() - parsed.ts > maxAgeMs) {
        localStorage.removeItem(storageKey);
      } else {
        hasCachedData = true;
        cachedData = parsed.data;
        cachedJson = JSON.stringify(parsed.data);
      }
    }
  } catch {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage access errors
    }
    hasCachedData = false;
    cachedData = undefined;
    cachedJson = null;
  }

  if (hasCachedData) {
    onData(cachedData, { fromCache: true });
  }

  try {
    const freshData = await fetcher();
    const freshJson = JSON.stringify(freshData);

    if (!hasCachedData || freshJson !== cachedJson) {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ data: freshData, ts: Date.now() }));
      } catch {
        // Ignore quota / storage write errors
      }
      onData(freshData, { fromCache: false });
    }
  } catch (err) {
    if (!hasCachedData) {
      throw err;
    }
    console.warn(`[cache] Revalidation failed for "${key}":`, err);
  }
}

/**
 * Remove all localStorage entries managed by Home Base.
 */
export function clearAppCache() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) {
        keys.push(k);
      }
    }
    for (const k of keys) {
      localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors
  }
}
