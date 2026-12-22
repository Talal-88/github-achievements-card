import { describe, expect, it } from 'vitest';
import {
  BADGE_IDS,
  isBadgeId,
  ONCE_BADGES,
  RULES_SOURCE,
  TIERED_BADGES,
  TIER_NAMES,
} from '../src/badges/rules.js';

describe('badge rules', () => {
  it('lists every badge once, tiered ones first', () => {
    expect(BADGE_IDS).toEqual([...Object.keys(TIERED_BADGES), ...Object.keys(ONCE_BADGES)]);
    expect(BADGE_IDS.every(isBadgeId)).toBe(true);
    expect(isBadgeId('toString')).toBe(false);
    expect(isBadgeId('Pull-Shark')).toBe(false);
  });

  it.each(Object.entries(TIERED_BADGES))('%s has four tiers that keep growing', (id, badge) => {
    expect(badge.id).toBe(id);
    expect(badge.tiers).toHaveLength(TIER_NAMES.length);
    expect(badge.tiers.every((target) => Number.isSafeInteger(target) && target > 0)).toBe(true);
    expect(new Set(badge.tiers).size).toBe(badge.tiers.length);
    expect([...badge.tiers].sort((a, b) => a - b)).toEqual([...badge.tiers]);
  });

  it.each(Object.entries(ONCE_BADGES))('%s is listed under its own id', (id, badge) => {
    expect(badge.id).toBe(id);
  });

  it('links the source of the tier counts', () => {
    expect(RULES_SOURCE).toMatch(/^https:\/\/github\.com\//);
  });
});
