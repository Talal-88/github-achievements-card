import { describe, expect, it } from 'vitest';
import { badgeProgress, type BadgeCounts } from '../src/badges/compute.js';
import { cardData, renderCard, renderErrorCard } from '../src/render/card.js';
import { THEMES } from '../src/render/themes.js';
import { assertWellFormedXml } from './helpers/xml.js';

/**
 * One badge at Bronze, one not earned yet, one at the highest tier and one estimate. Quickdraw was
 * likely earned, the other one-time badges were not found.
 */
const counts: BadgeCounts = {
  login: 'octocat',
  mergedPullRequests: 58,
  topRepositoryStars: 1,
  topRepository: 'octocat/hello-world',
  acceptedAnswers: 40,
  coAuthoredPullRequests: 3,
  likelyEarned: { quickdraw: true, yolo: false, 'public-sponsor': false },
};
const card = cardData(counts);

/** The line color of every badge icon, in order. */
function iconColors(svg: string): (string | undefined)[] {
  return [...svg.matchAll(/<g transform="[^"]+" fill="none" stroke="(#\w+)"/g)].map(
    ([, color]) => color,
  );
}

/** The width and color of every progress bar rectangle, track and fill, in order. */
function bars(svg: string): [number, string | undefined][] {
  const rects = svg.matchAll(
    /<rect x="64" y="\d+" width="([\d.]+)" height="8" rx="4" fill="(#\w+)"/g,
  );
  return [...rects].map(([, width, fill]) => [Number(width), fill]);
}

describe('renderCard', () => {
  it('draws the light card', async () => {
    await expect(renderCard(card)).toMatchFileSnapshot('__snapshots__/card-light.svg');
  });

  it('draws the dark card', async () => {
    await expect(renderCard(card, THEMES.dark)).toMatchFileSnapshot('__snapshots__/card-dark.svg');
  });

  it.each(Object.keys(THEMES))('is well-formed XML in the %s theme', (name) => {
    const theme = THEMES[name as keyof typeof THEMES];

    expect(() => assertWellFormedXml(renderCard(card, theme))).not.toThrow();
  });

  it('uses the colors of the theme it is given', () => {
    const svg = renderCard(card, THEMES.dark);

    expect(svg).toContain(`fill="${THEMES.dark.background}"`);
    expect(svg).not.toContain(THEMES.light.background);
  });

  it('gives screen readers a title and a description of every badge', () => {
    const svg = renderCard(card);

    expect(svg).toContain('role="img" aria-labelledby="card-title card-desc"');
    expect(svg).toContain('<title id="card-title">GitHub achievement progress for octocat</title>');
    expect(svg).toContain(
      '<desc id="card-desc">Pull Shark: Bronze, 58 merged pull requests, 70 more for Silver. ' +
        'Starstruck: Not earned yet, 1 star, 15 more to earn it. ' +
        'Galaxy Brain: Gold, 40 accepted answers, the highest tier. ' +
        'Pair Extraordinaire: Earned, ~3 co-authored merged pull requests, 7 more for Bronze. ' +
        'Quickdraw: Likely earned. YOLO: Not found. Public Sponsor: Not found.</desc>',
    );
  });

  it('fills each bar as far as the count is toward the next tier', () => {
    const { track, bar, barDone } = THEMES.light;

    expect(bars(renderCard(card))).toEqual([
      [392, track],
      [177.6, bar],
      [392, track],
      [24.5, bar],
      [392, track],
      [392, barDone],
      [392, track],
      [117.6, bar],
    ]);
  });

  it('marks an estimated count with "~"', () => {
    const svg = renderCard(card);

    expect(svg).toContain('>~3 co-authored merged pull requests, 7 more for Bronze</text>');
    expect(svg).toContain('>58 merged pull requests, 70 more for Silver</text>');
  });

  it('leaves the bar empty for a count of zero', () => {
    const none = badgeProgress({ ...counts, mergedPullRequests: 0, acceptedAnswers: 0 });

    const svg = renderCard({
      login: 'octocat',
      badges: [none[0], none[2]].filter((row) => !!row),
      onceBadges: [],
    });

    expect(bars(svg)).toEqual([
      [392, THEMES.light.track],
      [392, THEMES.light.track],
    ]);
  });

  it('escapes the text it shows', () => {
    const svg = renderCard({ ...card, login: 'a<b>&"c' });

    expect(svg).toContain('a&lt;b&gt;&amp;&quot;c');
    expect(() => assertWellFormedXml(svg)).not.toThrow();
  });

  it('grows with the number of badges', () => {
    const oneRow = renderCard({ ...card, badges: card.badges.slice(0, 1) });
    const oneRowOnly = renderCard({ ...card, badges: card.badges.slice(0, 1), onceBadges: [] });

    expect(oneRow).toContain('width="480" height="200" viewBox="0 0 480 200"');
    expect(oneRowOnly).toContain('width="480" height="140" viewBox="0 0 480 140"');
  });

  it('shows each one-time badge as likely earned or not found', () => {
    const svg = renderCard(card);
    const { barDone, icon } = THEMES.light;

    expect(svg).toContain('<text class="name" x="64" y="354">Quickdraw</text>');
    expect(svg).toContain('<text class="tier" x="64" y="370">Likely earned</text>');
    expect(svg).toContain('<text class="name" x="208" y="354">YOLO</text>');
    expect(svg).toContain('<text class="tier pending" x="208" y="370">Not found</text>');
    expect(svg).toContain('<text class="name" x="352" y="354">Public Sponsor</text>');
    expect(svg).toContain('<text class="tier pending" x="352" y="370">Not found</text>');
    expect(iconColors(svg)).toEqual([icon, icon, icon, icon, barDone, icon, icon]);
  });

  it('leaves hidden badges out of the card data', () => {
    const data = cardData(counts, ['starstruck', 'yolo']);

    expect(data.badges.map(({ badge }) => badge.id)).toEqual([
      'pull-shark',
      'galaxy-brain',
      'pair-extraordinaire',
    ]);
    expect(data.onceBadges.map(({ badge }) => badge.id)).toEqual(['quickdraw', 'public-sponsor']);
  });

  it('leaves out the one-time badges when there are none to show', () => {
    const svg = renderCard({ ...card, onceBadges: [] });

    expect(svg).not.toContain('<line');
    expect(svg).not.toContain('Quickdraw');
    expect(svg).toContain('width="480" height="332" viewBox="0 0 480 332"');
  });
});

describe('renderErrorCard', () => {
  const message = 'No GitHub user is called octocat-404.';

  it('draws the error card', async () => {
    await expect(renderErrorCard(message)).toMatchFileSnapshot('__snapshots__/error-light.svg');
  });

  it.each(Object.keys(THEMES))('is well-formed XML in the %s theme', (name) => {
    const theme = THEMES[name as keyof typeof THEMES];

    expect(() => assertWellFormedXml(renderErrorCard(message, theme))).not.toThrow();
  });

  it('tells screen readers what went wrong', () => {
    const svg = renderErrorCard(message);

    expect(svg).toContain('<title id="card-title">Could not show achievement progress</title>');
    expect(svg).toContain(`<desc id="card-desc">${message}</desc>`);
  });

  it('escapes the message', () => {
    const svg = renderErrorCard('"<b>" & more is not a valid GitHub username.');

    expect(svg).toContain('&quot;&lt;b&gt;&quot; &amp; more is not a valid GitHub username.');
    expect(() => assertWellFormedXml(svg)).not.toThrow();
  });

  it('cuts a message that does not fit on one line', () => {
    const svg = renderErrorCard('x'.repeat(100));

    expect(svg).toContain(`>${'x'.repeat(63)}…</text>`);
    expect(svg).not.toContain('x'.repeat(64));
  });
});
