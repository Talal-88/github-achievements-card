/**
 * A small in-memory cache whose entries expire. Each running copy of the app has its own, and it
 * is empty after a cold start, so it only saves requests and never has to be right.
 */
export interface TtlCache<V> {
  /** The value stored for a key, or undefined when there is none or it expired. */
  get(key: string, now: number): V | undefined;
  set(key: string, value: V, now: number): void;
  readonly size: number;
}

export interface TtlCacheOptions {
  /** How long an entry lasts, in milliseconds. */
  ttlMs: number;
  /** The most entries kept. Past it, the oldest entry is dropped. */
  maxEntries: number;
}

export function createTtlCache<V>({ ttlMs, maxEntries }: TtlCacheOptions): TtlCache<V> {
  // A Map keeps keys in the order they were set, so the first key is the oldest.
  const entries = new Map<string, { value: V; expiresAt: number }>();
  return {
    get(key, now) {
      const entry = entries.get(key);
      if (entry === undefined) {
        return undefined;
      }
      if (now >= entry.expiresAt) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value, now) {
      entries.delete(key);
      entries.set(key, { value, expiresAt: now + ttlMs });
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next();
        if (oldest.done === true) {
          break;
        }
        entries.delete(oldest.value);
      }
    },
    get size() {
      return entries.size;
    },
  };
}
