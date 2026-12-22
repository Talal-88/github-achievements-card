import { describe, expect, it } from 'vitest';
import { percentile, summarize } from '../scripts/lib/stats.js';

describe('percentile', () => {
  it('takes the nearest rank', () => {
    const values = [5, 1, 4, 2, 3];

    expect(percentile(values, 0.5)).toBe(3);
    expect(percentile(values, 0.95)).toBe(5);
    expect(percentile(values, 0.2)).toBe(1);
    expect(percentile(values, 0)).toBe(1);
  });

  it('gives the 95th value of 100 as p95', () => {
    const values = Array.from({ length: 100 }, (_, index) => index + 1);

    expect(percentile(values, 0.95)).toBe(95);
  });

  it('refuses an empty list', () => {
    expect(() => percentile([], 0.5)).toThrow(RangeError);
  });
});

describe('summarize', () => {
  it('gives the count, median, p95 and range', () => {
    expect(summarize([30, 10, 20])).toEqual({ count: 3, median: 20, p95: 30, min: 10, max: 30 });
  });
});
