import {
  badgeProgress,
  onceBadgeStatus,
  type BadgeCounts,
  type BadgeProgress,
  type OnceBadgeStatus,
} from '../badges/compute.js';
import { onceLabel, progressDetail, tierLabel } from '../badges/describe.js';
import type { BadgeId } from '../badges/rules.js';
import { BADGE_ICONS, type IconId } from './icons.js';
import { THEMES, type Theme } from './themes.js';
import { escapeXml, truncate } from './xml.js';

/** What the card shows: whose progress it is, and how far they are with each badge. */
export interface CardData {
  login: string;
  /** The tiered badges, one row each. */
  badges: readonly BadgeProgress[];
  /** The one-time badges, side by side below the rows. Empty to leave them out. */
  onceBadges: readonly OnceBadgeStatus[];
}

const WIDTH = 480;
const PADDING = 24;
/** Where the first badge row starts. */
const HEADER_HEIGHT = 68;
const ROW_HEIGHT = 64;
const ICON_SIZE = 28;
/** Where badge names, bars and details start, right of the icons. */
const TEXT_X = PADDING + ICON_SIZE + 12;
const BAR_WIDTH = WIDTH - TEXT_X - PADDING;
const BAR_HEIGHT = 8;
/** The height of the one-time badges, below the rows. */
const ONCE_HEIGHT = 60;
/** Three one-time badges side by side fill the width inside the padding. */
const ONCE_COLUMN_WIDTH = (WIDTH - 2 * PADDING) / 3;
const FONTS = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;
/** About as many characters as fit on one line of the error card. */
const MAX_MESSAGE_LENGTH = 64;
const ERROR_TITLE = 'Could not show achievement progress';

/** The card for a user's counts: the tiered badges, then the one-time badges, without `hide`. */
export function cardData(counts: BadgeCounts, hide: readonly BadgeId[] = []): CardData {
  const shown = ({ badge }: { badge: { id: BadgeId } }) => !hide.includes(badge.id);
  return {
    login: counts.login,
    badges: badgeProgress(counts).filter(shown),
    onceBadges: onceBadgeStatus(counts).filter(shown),
  };
}

/**
 * Renders the card as a standalone SVG. Its layout is fixed, so nothing depends on measuring
 * text. Screen readers read the title and the description, which say what the card shows.
 */
export function renderCard(data: CardData, theme: Theme = THEMES.light): string {
  const onceTop = HEADER_HEIGHT + data.badges.length * ROW_HEIGHT;
  const height = onceTop + (data.onceBadges.length > 0 ? ONCE_HEIGHT : 0) + 8;
  const description = [
    ...data.badges.map(({ badge, progress, estimate }) => {
      return `${badge.name}: ${tierLabel(progress)}, ${progressDetail(badge, progress, estimate)}.`;
    }),
    ...data.onceBadges.map(({ badge, likelyEarned }) => {
      return `${badge.name}: ${onceLabel(likelyEarned)}.`;
    }),
  ].join(' ');
  return svg({
    height,
    title: `GitHub achievement progress for ${data.login}`,
    description,
    theme,
    body: [
      `<text class="title" x="${PADDING}" y="36">${escapeXml(data.login)}</text>`,
      `<text class="subtitle" x="${PADDING}" y="56">GitHub achievement progress</text>`,
      ...data.badges.map((row, index) => {
        return renderRow(row, HEADER_HEIGHT + index * ROW_HEIGHT, theme);
      }),
      ...renderOnceBadges(data.onceBadges, onceTop, theme),
    ],
  });
}

/**
 * Renders a card that says why the progress cannot be shown, such as an unknown user or a rate
 * limit. It is a valid image, so a README shows the reason instead of a broken image. A message
 * longer than one line is cut short.
 */
export function renderErrorCard(message: string, theme: Theme = THEMES.light): string {
  const shown = truncate(message, MAX_MESSAGE_LENGTH);
  return svg({
    height: 84,
    title: ERROR_TITLE,
    description: shown,
    theme,
    body: [
      `<text class="title" x="${PADDING}" y="36">${ERROR_TITLE}</text>`,
      `<text class="subtitle" x="${PADDING}" y="60">${escapeXml(shown)}</text>`,
    ],
  });
}

function renderRow(
  { badge, progress, estimate }: BadgeProgress,
  top: number,
  theme: Theme,
): string {
  const iconX = PADDING + ICON_SIZE / 2;
  const iconY = top + 18;
  const barY = top + 24;
  const filled = Math.round(progress.fraction * BAR_WIDTH * 10) / 10;
  const barColor = progress.next === null ? theme.barDone : theme.bar;
  const tierClass = progress.tier === null ? 'tier pending' : 'tier';
  const lines = [
    renderIcon(badge.id, iconX, iconY, theme.icon, theme),
    `<text class="name" x="${TEXT_X}" y="${top + 16}">${escapeXml(badge.name)}</text>`,
    `<text class="${tierClass}" x="${WIDTH - PADDING}" y="${top + 16}" text-anchor="end">${escapeXml(tierLabel(progress))}</text>`,
    `<rect x="${TEXT_X}" y="${barY}" width="${BAR_WIDTH}" height="${BAR_HEIGHT}" rx="${BAR_HEIGHT / 2}" fill="${theme.track}"/>`,
  ];
  if (filled > 0) {
    lines.push(
      `<rect x="${TEXT_X}" y="${barY}" width="${filled}" height="${BAR_HEIGHT}" rx="${BAR_HEIGHT / 2}" fill="${barColor}"/>`,
    );
  }
  lines.push(
    `<text class="detail" x="${TEXT_X}" y="${top + 50}">${escapeXml(progressDetail(badge, progress, estimate))}</text>`,
  );
  return lines.join('\n');
}

/**
 * The one-time badges side by side, below a line. Each has its icon, its name and whether it was
 * likely earned. The icon of a likely earned badge takes the color of a finished bar.
 */
function renderOnceBadges(
  statuses: readonly OnceBadgeStatus[],
  top: number,
  theme: Theme,
): string[] {
  if (statuses.length === 0) {
    return [];
  }
  const line = `<line x1="${PADDING}" y1="${top + 0.5}" x2="${WIDTH - PADDING}" y2="${top + 0.5}" stroke="${theme.border}"/>`;
  const columns = statuses.map(({ badge, likelyEarned }, index) => {
    const left = PADDING + index * ONCE_COLUMN_WIDTH;
    const textX = left + ICON_SIZE + 12;
    const iconColor = likelyEarned ? theme.barDone : theme.icon;
    const statusClass = likelyEarned ? 'tier' : 'tier pending';
    return [
      renderIcon(badge.id, left + ICON_SIZE / 2, top + 34, iconColor, theme),
      `<text class="name" x="${textX}" y="${top + 30}">${escapeXml(badge.name)}</text>`,
      `<text class="${statusClass}" x="${textX}" y="${top + 46}">${onceLabel(likelyEarned)}</text>`,
    ].join('\n');
  });
  return [line, ...columns];
}

/** A badge's icon in a circle centered on (x, y), with its lines in the given color. */
function renderIcon(id: IconId, x: number, y: number, color: string, theme: Theme): string {
  return [
    `<circle cx="${x}" cy="${y}" r="${ICON_SIZE / 2}" fill="${theme.iconBackground}" stroke="${theme.border}"/>`,
    `<g transform="translate(${x - 8} ${y - 8})" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${BADGE_ICONS[id]}</g>`,
  ].join('\n');
}

interface SvgParts {
  height: number;
  /** The accessible name, which screen readers announce. */
  title: string;
  /** The accessible description, which screen readers can read after the name. */
  description: string;
  theme: Theme;
  body: string[];
}

/** The frame every card shares: the size, the accessible title and description, and the styles. */
function svg({ height, title, description, theme, body }: SvgParts): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-labelledby="card-title card-desc">`,
    `<title id="card-title">${escapeXml(title)}</title>`,
    `<desc id="card-desc">${escapeXml(description)}</desc>`,
    '<style>',
    `text { font-family: ${FONTS}; fill: ${theme.text}; }`,
    '.title { font-size: 18px; font-weight: 600; }',
    `.subtitle { font-size: 13px; fill: ${theme.muted}; }`,
    '.name { font-size: 14px; font-weight: 600; }',
    '.tier { font-size: 12px; font-weight: 600; }',
    `.pending { font-weight: 400; fill: ${theme.muted}; }`,
    `.detail { font-size: 12px; fill: ${theme.muted}; }`,
    '</style>',
    `<rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${height - 1}" rx="6" fill="${theme.background}" stroke="${theme.border}"/>`,
    ...body,
    '</svg>',
    '',
  ].join('\n');
}
