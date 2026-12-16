import { describe, expect, it } from 'vitest';
import { tierProgress, type TierProgress } from '../src/badges/progress.js';
import { TIERED_BADGES } from '../src/badges/rules.js';

/** Pull Shark's tiers: 2, 16, 128 and 1024 merged pull requests. */
const PULL_SHARK = TIERED_BADGES['pull-shark'].tiers;

describe('tierProgress', () => {
  it.each<[number, TierProgress['tier'], TierProgress['next'], number]>([
    [0, null, { tier: 'Default', target: 2, remaining: 2 }, 0],
    [1, null, { tier: 'Default', target: 2, remaining: 1 }, 0.5],
    [2, 'Default', { tier: 'Bronze', target: 16, remaining: 14 }, 0.125],
    [15, 'Default', { tier: 'Bronze', target: 16, remaining: 1 }, 15 / 16],
    [16, 'Bronze', { tier: 'Silver', target: 128, remaining: 112 }, 0.125],
    [128, 'Silver', { tier: 'Gold', target: 1024, remaining: 896 }, 0.125],
    [1023, 'Silver', { tier: 'Gold', target: 1024, remaining: 1 }, 1023 / 1024],
    [1024, 'Gold', null, 1],
    [5000, 'Gold', null, 1],
  ])('%i merged pull requests give tier %s', (count, tier, next, fraction) => {
    expect(tierProgress(count, PULL_SHARK)).toEqual({ count, tier, next, fraction });
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects the count %s', (count) => {
    expect(() => tierProgress(count, PULL_SHARK)).toThrow(RangeError);
  });
});
