import { TIER_NAMES, type TieredBadge, type TierName } from './rules.js';

export interface NextTier {
  tier: TierName;
  /** The count the next tier needs. */
  target: number;
  /** How many more are needed to reach it. */
  remaining: number;
}

export interface TierProgress {
  count: number;
  /** The highest tier reached, or null before the first one. */
  tier: TierName | null;
  /** The next tier, or null once Gold is reached. */
  next: NextTier | null;
  /** How far the count is toward the next tier's target, from 0 to 1. It is 1 after Gold. */
  fraction: number;
}

/** Works out which tier a count reaches and how far it is toward the next one. */
export function tierProgress(count: number, tiers: TieredBadge['tiers']): TierProgress {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError(`A count must be a whole number of 0 or more, not ${count}.`);
  }
  const reached = tiers.filter((target) => count >= target).length;
  const tier = TIER_NAMES[reached - 1] ?? null;
  const target = tiers[reached];
  const nextTier = TIER_NAMES[reached];
  if (target === undefined || nextTier === undefined) {
    return { count, tier, next: null, fraction: 1 };
  }
  return {
    count,
    tier,
    next: { tier: nextTier, target, remaining: target - count },
    fraction: count / target,
  };
}
