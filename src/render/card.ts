import type { BadgeProgress } from '../badges/compute.js';
import { progressDetail, tierLabel } from '../badges/describe.js';
import { BADGE_ICONS } from './icons.js';
import { THEMES, type Theme } from './themes.js';
import { escapeXml, truncate } from './xml.js';

/** What the card shows: whose progress it is, and the progress toward each badge. */
export interface CardData {
  login: string;
  badges: readonly BadgeProgress[];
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
const FONTS = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;
/** About as many characters as fit on one line of the error card. */
const MAX_MESSAGE_LENGTH = 64;
const ERROR_TITLE = 'Could not show achievement progress';

/**
 * Renders the card as a standalone SVG. Its layout is fixed, so nothing depends on measuring
 * text. Screen readers read the title and the description, which say what the card shows.
 */
export function renderCard(data: CardData, theme: Theme = THEMES.light): string {
  const height = HEADER_HEIGHT + data.badges.length * ROW_HEIGHT + 8;
  const description = data.badges
    .map(({ badge, progress, estimate }) => {
      return `${badge.name}: ${tierLabel(progress)}, ${progressDetail(badge, progress, estimate)}.`;
    })
    .join(' ');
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
    `<circle cx="${iconX}" cy="${iconY}" r="${ICON_SIZE / 2}" fill="${theme.iconBackground}" stroke="${theme.border}"/>`,
    `<g transform="translate(${iconX - 8} ${iconY - 8})" fill="none" stroke="${theme.icon}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${BADGE_ICONS[badge.id]}</g>`,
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
