const CACHE_PREFIX = 'ksm_cache_v1:';
const memoryStore = new Map();
const inFlightRequests = new Map();

function readStorage(fullKey) {
    if (memoryStore.has(fullKey)) {
        return memoryStore.get(fullKey);
    }
    try {
        const raw = localStorage.getItem(fullKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        memoryStore.set(fullKey, parsed);
        return parsed;
    } catch {
        return null;
    }
}

function writeStorage(fullKey, entry) {
    memoryStore.set(fullKey, entry);
    try {
        localStorage.setItem(fullKey, JSON.stringify(entry));
    } catch {
        // Ignore storage quota errors
    }
}

function removeStorage(fullKey) {
    memoryStore.delete(fullKey);
    try {
        localStorage.removeItem(fullKey);
    } catch {
        // Ignore
    }
}

export function getCachedData(key, maxAgeMs = 5 * 60 * 1000) {
    const entry = readStorage(CACHE_PREFIX + key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > maxAgeMs) {
        removeStorage(CACHE_PREFIX + key);
        return null;
    }
    return entry.data;
}

export function setCachedData(key, data) {
    writeStorage(CACHE_PREFIX + key, {
        data,
        timestamp: Date.now()
    });
}

export function invalidateCache(keyPrefix) {
    const targetPrefix = CACHE_PREFIX + keyPrefix;

    for (const key of Array.from(memoryStore.keys())) {
        if (key.startsWith(targetPrefix)) {
            memoryStore.delete(key);
        }
    }

    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const storageKey = localStorage.key(i);
            if (storageKey && storageKey.startsWith(targetPrefix)) {
                localStorage.removeItem(storageKey);
            }
        }
    } catch {
        // Ignore
    }
}

export function clearAllCache() {
    memoryStore.clear();
    inFlightRequests.clear();
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const storageKey = localStorage.key(i);
            if (storageKey && storageKey.startsWith(CACHE_PREFIX)) {
                localStorage.removeItem(storageKey);
            }
        }
    } catch {
        // Ignore
    }
}

/**
 * Stale-While-Revalidate + Request Deduplication:
 * - Within `freshTtlMs`: returns cached response immediately (0 network requests).
 * - Between `freshTtlMs` and `maxTtlMs`: returns cached response immediately AND refreshes in the background.
 * - Deduplicates simultaneous calls for the same key into 1 single network request.
 */
export async function fetchWithCache(
    key,
    fetcher,
    {
        freshTtlMs = 45 * 1000,
        maxTtlMs = 5 * 60 * 1000,
        forceRefresh = false,
        onBackgroundUpdate = null
    } = {}
) {
    const fullKey = CACHE_PREFIX + key;
    const now = Date.now();
    const cached = !forceRefresh ? readStorage(fullKey) : null;

    if (cached) {
        const age = now - cached.timestamp;

        // 1. Fresh cache -> zero backend call
        if (age <= freshTtlMs) {
            return cached.data;
        }

        // 2. Stale cache -> return immediately, sync quietly in background
        if (age <= maxTtlMs) {
            if (!inFlightRequests.has(fullKey)) {
                const bgPromise = fetcher()
                    .then((freshResult) => {
                        if (freshResult && freshResult.ok) {
                            writeStorage(fullKey, {
                                data: freshResult,
                                timestamp: Date.now()
                            });
                            if (typeof onBackgroundUpdate === 'function') {
                                onBackgroundUpdate(freshResult);
                            }
                        }
                        return freshResult;
                    })
                    .catch(() => cached.data)
                    .finally(() => {
                        inFlightRequests.delete(fullKey);
                    });

                inFlightRequests.set(fullKey, bgPromise);
            }
            return cached.data;
        }
    }

    // 3. Cache miss or expired -> deduplicated foreground fetch
    if (inFlightRequests.has(fullKey)) {
        return inFlightRequests.get(fullKey);
    }

    const requestPromise = fetcher()
        .then((result) => {
            if (result && result.ok) {
                writeStorage(fullKey, {
                    data: result,
                    timestamp: Date.now()
                });
            }
            return result;
        })
        .finally(() => {
            inFlightRequests.delete(fullKey);
        });

    inFlightRequests.set(fullKey, requestPromise);
    return requestPromise;
}