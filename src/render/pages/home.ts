import { BADGE_IDS, ONCE_BADGES, TIERED_BADGES, type BadgeId } from '../../badges/rules.js';
import { html, type Html } from './html.js';
import { layout, REPOSITORY_URL } from './layout.js';

/** What the start page was asked for. */
export interface HomeQuery {
  /** The username as typed, or empty before anyone typed one. */
  user: string;
  hide: readonly BadgeId[];
  /** Why the username can't be used, when it can't. */
  error?: string;
}

const BADGE_NAMES: Record<BadgeId, string> = Object.fromEntries(
  [...Object.values(TIERED_BADGES), ...Object.values(ONCE_BADGES)].map(({ id, name }) => [
    id,
    name,
  ]),
) as Record<BadgeId, string>;

/**
 * The start page: a form for a username and the badges to leave out, then the card in both themes
 * and a snippet for a profile README. `origin` is where this app runs, for the snippet's links.
 */
export function homePage(query: HomeQuery, origin: string): Html {
  const ready = query.user !== '' && query.error === undefined;
  const body = html`
    <h1>See how close you are to your next GitHub achievement</h1>
    <p class="lead">
      A card for your profile README with your progress toward Pull Shark, Starstruck, Galaxy Brain
      and Pair Extraordinaire, and whether you likely earned Quickdraw, YOLO and Public Sponsor. It
      links to a list of open issues you could fix next.
    </p>
    <form method="get" action="/">
      <label>
        GitHub username
        <input
          type="text"
          name="user"
          value="${query.user}"
          required
          autocapitalize="none"
          spellcheck="false"
          ${query.error === undefined ? '' : html`aria-invalid="true" aria-describedby="user-error"`}
        />
      </label>
      <fieldset>
        <legend>Leave out</legend>
        ${BADGE_IDS.map(
          (id) =>
            html`<label class="check">
              <input
                type="checkbox"
                name="hide"
                value="${id}"
                ${query.hide.includes(id) ? 'checked' : ''}
              />
              ${BADGE_NAMES[id]}
            </label>`,
        )}
      </fieldset>
      <button type="submit">Show my card</button>
    </form>
    ${
      query.error === undefined
        ? ''
        : html`<p id="user-error" class="notice" role="alert">${query.error}</p>`
    }
    ${ready ? preview(query, origin) : ''}
    <h2>How it works</h2>
    <p>
      The card reads public data through GitHub's API, never your private activity, and updates
      every few hours. GitHub doesn't publish the badge rules, so the counts follow a community list
      and some are estimates, marked with <code>~</code>.
      <a href="${REPOSITORY_URL}/blob/main/docs/badges.md">How each badge is counted</a>.
    </p>
  `;
  return layout({
    title: 'GitHub achievements card',
    description:
      'See how close you are to your next GitHub achievement, then find an issue to fix.',
    body,
  });
}

function preview(query: HomeQuery, origin: string): Html {
  const cardPath = cardUrl('', query, 'light');
  return html`
    <h2>Your card</h2>
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="${cardUrl('', query, 'dark')}" />
      <img
        class="card"
        src="${cardPath}"
        width="480"
        alt="GitHub achievement progress for ${query.user}"
      />
    </picture>
    <p><a href="/u/${query.user}">Find open issues for ${query.user}</a></p>
    <h2>Add it to your profile</h2>
    <p>
      Put this in the README of your profile repository, the one named ${query.user}/${query.user}.
      Readers who use GitHub's dark theme see the dark card, and the card links to your list of
      issues.
    </p>
    <pre><code>${snippet(query, origin)}</code></pre>
  `;
}

/** The HTML for a profile README. It is shown as text, so the page escapes it. */
export function snippet(query: HomeQuery, origin: string): string {
  return [
    `<a href="${origin}/u/${query.user}">`,
    '  <picture>',
    `    <source media="(prefers-color-scheme: dark)" srcset="${cardUrl(origin, query, 'dark')}">`,
    `    <img alt="GitHub achievement progress for ${query.user}" src="${cardUrl(origin, query, 'light')}">`,
    '  </picture>',
    '</a>',
  ].join('\n');
}

function cardUrl(origin: string, query: HomeQuery, theme: 'light' | 'dark'): string {
  const params = new URLSearchParams({ user: query.user });
  if (theme === 'dark') {
    params.set('theme', 'dark');
  }
  if (query.hide.length > 0) {
    params.set('hide', query.hide.join(','));
  }
  // Commas read better than %2C in a README, and are safe in a query string.
  return `${origin}/api/card?${params.toString().replaceAll('%2C', ',')}`;
}
