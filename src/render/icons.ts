import type { OnceBadgeId, TieredBadgeId } from '../badges/rules.js';

export type IconId = TieredBadgeId | OnceBadgeId;

/**
 * A line icon for each badge, drawn for this project on a 16 by 16 grid. They are not GitHub's
 * badge artwork. The card draws them with a 1.5 stroke and no fill.
 */
export const BADGE_ICONS: Readonly<Record<IconId, string>> = {
  // Two branches joining: a merged pull request.
  'pull-shark':
    '<circle cx="4" cy="3.5" r="1.75"/><circle cx="4" cy="12.5" r="1.75"/><circle cx="12" cy="8" r="1.75"/><path d="M4 5.25v5.5M4 5.25c0 2 1.75 2.75 6.25 2.75"/>',
  // A star.
  starstruck:
    '<polygon points="8,1.9 9.53,6.3 14.18,6.39 10.47,9.2 11.82,13.66 8,11 4.18,13.66 5.53,9.2 1.82,6.39 6.47,6.3"/>',
  // A speech bubble with a check mark: an accepted answer.
  'galaxy-brain':
    '<path d="M3 3.25h10a1.25 1.25 0 0 1 1.25 1.25v5.5a1.25 1.25 0 0 1-1.25 1.25H7.5l-3 2.5v-2.5H3a1.25 1.25 0 0 1-1.25-1.25V4.5A1.25 1.25 0 0 1 3 3.25z"/><path d="M5.75 7.25l1.5 1.5 3-3.25"/>',
  // Two people: co-authors.
  'pair-extraordinaire':
    '<circle cx="5.5" cy="5.25" r="2"/><circle cx="11" cy="5.25" r="2"/><path d="M1.75 13.25c0-2.25 1.65-3.75 3.75-3.75s3.75 1.5 3.75 3.75M9.75 9.6c.4-.07.82-.1 1.25-.1 2.1 0 3.75 1.5 3.75 3.75"/>',
  // A stopwatch: closed within minutes.
  quickdraw:
    '<circle cx="8" cy="9.25" r="5.25"/><path d="M6.5 1.75h3M8 1.75V4M8 9.25V6.5M11.75 5.5l1-1"/>',
  // A lightning bolt: merged in a flash, before a review.
  yolo: '<path d="M9 1.75L3.75 9h4l-1 5.25L12.25 7h-4z"/>',
  // A heart: support for open source.
  'public-sponsor':
    '<path d="M8 13.5S2 10 2 5.9a3.15 3.15 0 0 1 6-1.5 3.15 3.15 0 0 1 6 1.5C14 10 8 13.5 8 13.5z"/>',
};
