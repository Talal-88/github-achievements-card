/**
 * The achievements the card tracks and the count each tier needs.
 *
 * GitHub does not publish these numbers. They come from a community list that records what people
 * see on their profiles, so they can change without notice. When they do, this file is the only
 * place to update.
 */
export const RULES_SOURCE = 'https://github.com/Schweinepriester/github-profile-achievements';

/** Tier names in order. GitHub shows them as the plain badge, then x2, x3 and x4. */
export const TIER_NAMES = ['Default', 'Bronze', 'Silver', 'Gold'] as const;
export type TierName = (typeof TIER_NAMES)[number];

export type TieredBadgeId = 'pull-shark' | 'starstruck' | 'galaxy-brain' | 'pair-extraordinaire';
export type OnceBadgeId = 'quickdraw' | 'yolo' | 'public-sponsor';
export type BadgeId = TieredBadgeId | OnceBadgeId;

/** Every badge the card can show, in the order it shows them. */
export const BADGE_IDS: readonly BadgeId[] = [
  'pull-shark',
  'starstruck',
  'galaxy-brain',
  'pair-extraordinaire',
  'quickdraw',
  'yolo',
  'public-sponsor',
];

/** Whether a string names a badge the card shows. */
export function isBadgeId(value: string): value is BadgeId {
  return (BADGE_IDS as readonly string[]).includes(value);
}

/** A noun for what a badge counts: one form for a count of 1, another for any other count. */
export interface Unit {
  one: string;
  other: string;
}

/** A badge with four tiers, earned by reaching a count. */
export interface TieredBadge {
  id: TieredBadgeId;
  name: string;
  /** What GitHub rewards, in a few words. */
  description: string;
  /** What the count measures. */
  unit: Unit;
  /** The count each tier needs: Default, Bronze, Silver and Gold. */
  tiers: readonly [number, number, number, number];
}

/** A badge that is earned once and has no tiers. */
export interface OnceBadge {
  id: OnceBadgeId;
  name: string;
  /** What GitHub rewards, in a few words. */
  description: string;
}

export const TIERED_BADGES: Readonly<Record<TieredBadgeId, TieredBadge>> = {
  'pull-shark': {
    id: 'pull-shark',
    name: 'Pull Shark',
    description: 'Opened pull requests that were merged',
    unit: { one: 'merged pull request', other: 'merged pull requests' },
    tiers: [2, 16, 128, 1024],
  },
  starstruck: {
    id: 'starstruck',
    name: 'Starstruck',
    description: 'Created a repository that many people starred',
    unit: { one: 'star', other: 'stars' },
    tiers: [16, 128, 512, 4096],
  },
  'galaxy-brain': {
    id: 'galaxy-brain',
    name: 'Galaxy Brain',
    description: 'Gave answers that were accepted in discussions',
    unit: { one: 'accepted answer', other: 'accepted answers' },
    tiers: [2, 8, 16, 32],
  },
  'pair-extraordinaire': {
    id: 'pair-extraordinaire',
    name: 'Pair Extraordinaire',
    description: 'Co-authored commits in merged pull requests',
    unit: {
      one: 'co-authored merged pull request',
      other: 'co-authored merged pull requests',
    },
    tiers: [1, 10, 24, 48],
  },
};

export const ONCE_BADGES: Readonly<Record<OnceBadgeId, OnceBadge>> = {
  quickdraw: {
    id: 'quickdraw',
    name: 'Quickdraw',
    description: 'Closed an issue or pull request within 5 minutes of opening it',
  },
  yolo: {
    id: 'yolo',
    name: 'YOLO',
    description: 'Merged a pull request without a review',
  },
  'public-sponsor': {
    id: 'public-sponsor',
    name: 'Public Sponsor',
    description: 'Sponsored an open source contributor through GitHub Sponsors',
  },
};
