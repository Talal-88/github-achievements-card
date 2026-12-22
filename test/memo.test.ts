import { describe, expect, it } from 'vitest';
import { createTtlCache } from '../src/lib/memo.js';

describe('createTtlCache', () => {
  it('keeps a value until it expires', () => {
    const cache = createTtlCache<string>({ ttlMs: 1000, maxEntries: 10 });

    cache.set('a', 'first', 0);

    expect(cache.get('a', 999)).toBe('first');
    expect(cache.get('a', 1000)).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('has nothing for a key it was never given', () => {
    expect(createTtlCache({ ttlMs: 1000, maxEntries: 10 }).get('a', 0)).toBeUndefined();
  });

  it('starts the time again when a key is set again', () => {
    const cache = createTtlCache<string>({ ttlMs: 1000, maxEntries: 10 });

    cache.set('a', 'first', 0);
    cache.set('a', 'second', 500);

    expect(cache.get('a', 1200)).toBe('second');
  });

  it('drops the oldest entries past the limit', () => {
    const cache = createTtlCache<number>({ ttlMs: 1000, maxEntries: 2 });

    cache.set('a', 1, 0);
    cache.set('b', 2, 0);
    cache.set('a', 3, 0);
    cache.set('c', 4, 0);

    expect(cache.size).toBe(2);
    expect(cache.get('b', 0)).toBeUndefined();
    expect(cache.get('a', 0)).toBe(3);
    expect(cache.get('c', 0)).toBe(4);
  });
});
