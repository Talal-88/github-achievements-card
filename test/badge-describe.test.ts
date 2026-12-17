import { describe, expect, it } from 'vitest';
import { formatCount, onceLabel, progressDetail, tierLabel } from '../src/badges/describe.js';
import { tierProgress } from '../src/badges/progress.js';
import { TIERED_BADGES } from '../src/badges/rules.js';

const pullShark = TIERED_BADGES['pull-shark'];
const starstruck = TIERED_BADGES.starstruck;

describe('formatCount', () => {
  it.each([
    [0, '0 stars'],
    [1, '1 star'],
    [2, '2 stars'],
    [4096, '4,096 stars'],
  ])('writes %i as "%s"', (count, text) => {
    expect(formatCount(count, starstruck.unit)).toBe(text);
  });
});

describe('tierLabel and progressDetail', () => {
  it.each([
    [0, 'Not earned yet', '0 merged pull requests, 2 more to earn it'],
    [1, 'Not earned yet', '1 merged pull request, 1 more to earn it'],
    [2, 'Earned', '2 merged pull requests, 14 more for Bronze'],
    [58, 'Bronze', '58 merged pull requests, 70 more for Silver'],
    [1023, 'Silver', '1,023 merged pull requests, 1 more for Gold'],
    [1024, 'Gold', '1,024 merged pull requests, the highest tier'],
  ])('describe %i merged pull requests', (count, label, detail) => {
    const progress = tierProgress(count, pullShark.tiers);

    expect(tierLabel(progress)).toBe(label);
    expect(progressDetail(pullShark, progress)).toBe(detail);
  });

  it('separates thousands in what is left to the next tier', () => {
    const progress = tierProgress(3000, starstruck.tiers);

    expect(progressDetail(starstruck, progress)).toBe('3,000 stars, 1,096 more for Gold');
  });

  it('marks an estimated count with "~"', () => {
    const pair = TIERED_BADGES['pair-extraordinaire'];
    const progress = tierProgress(3, pair.tiers);

    expect(progressDetail(pair, progress, true)).toBe(
      '~3 co-authored merged pull requests, 7 more for Bronze',
    );
    expect(progressDetail(pair, progress)).toBe(
      '3 co-authored merged pull requests, 7 more for Bronze',
    );
  });
});

describe('onceLabel', () => {
  it('says whether a one-time badge was likely earned', () => {
    expect(onceLabel(true)).toBe('Likely earned');
    expect(onceLabel(false)).toBe('Not found');
  });
});
