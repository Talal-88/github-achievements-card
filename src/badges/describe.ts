import type { TierProgress } from './progress.js';
import type { TieredBadge, Unit } from './rules.js';

/** A count with its noun, such as "1 star" or "1,024 merged pull requests". */
export function formatCount(count: number, unit: Unit): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? unit.one : unit.other}`;
}

/** The tier reached, in words: "Not earned yet", "Earned" for the plain badge, or the tier name. */
export function tierLabel(progress: TierProgress): string {
  if (progress.tier === null) {
    return 'Not earned yet';
  }
  return progress.tier === 'Default' ? 'Earned' : progress.tier;
}

/** Whether a one-time badge was likely earned, in words. */
export function onceLabel(likelyEarned: boolean): string {
  return likelyEarned ? 'Likely earned' : 'Not found';
}

/**
 * The count and what the next tier needs, such as "58 merged pull requests, 70 more for Silver".
 * An estimated count starts with "~".
 */
export function progressDetail(
  badge: TieredBadge,
  progress: TierProgress,
  estimate = false,
): string {
  const count = `${estimate ? '~' : ''}${formatCount(progress.count, badge.unit)}`;
  const { next } = progress;
  if (next === null) {
    return `${count}, the highest tier`;
  }
  const remaining = next.remaining.toLocaleString('en-US');
  return progress.tier === null
    ? `${count}, ${remaining} more to earn it`
    : `${count}, ${remaining} more for ${next.tier}`;
}
