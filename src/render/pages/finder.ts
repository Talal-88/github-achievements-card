import type { FinderResult, ScoredIssue } from '../../finder/find.js';
import type { FinderFailure } from '../../finder/request.js';
import type { Grade, RepositoryScore } from '../../finder/score.js';
import { html, type Html } from './html.js';
import { layout } from './layout.js';

/** What each grade says on the page. The color repeats it, so the words carry the meaning. */
export const GRADE_LABELS: Record<Grade, string> = {
  good: 'Answers quickly',
  slow: 'Slow to answer',
  unknown: 'Not enough data',
  unlikely: 'Unlikely to merge',
};

/** What the page was asked for, so the form can show it again. */
export interface FinderQuery {
  user: string;
  /** What was typed for languages, as typed. */
  lang: string;
  all: boolean;
}

/** The finder page for a list of issues. `now` is for "updated 3 days ago". */
export function finderPage(result: FinderResult, query: FinderQuery, now: number): Html {
  const languages = listOf(result.languages);
  const intro =
    result.languages.length === 0
      ? html`<p class="lead">
          ${result.user} has no public repositories with code yet, so there are no languages to
          search. Type up to three languages to search those instead.
        </p>`
      : html`<p class="lead">
          Open <code>good first issue</code> and <code>help wanted</code> issues in ${languages}
          that nobody has claimed yet. Each one says how its repository answers pull requests from
          people outside the project.
          <a href="https://github.com/Talal-88/github-achievements-card/blob/main/docs/scoring.md"
            >How the grades work</a
          >.
        </p>`;
  const body = html`
    <h1>Free issues for <a href="https://github.com/${result.user}">${result.user}</a></h1>
    ${intro} ${searchForm(query)}
    ${
      result.issues.length === 0
        ? html`<p class="notice">
            No free issues found right now. Try other languages, or come back later: new issues are
            opened every day.
          </p>`
        : html`<ol class="issues">
            ${result.issues.map((issue) => issueItem(issue, now))}
          </ol>`
    }
    ${hiddenNotice(result, query)}
    <p class="muted">
      The same list as JSON:
      <a href="${apiUrl(query)}"><code>${apiUrl(query)}</code></a>
    </p>
  `;
  return layout({
    title: `Free issues for ${result.user}`,
    description: `Open issues in ${languages || 'your languages'} that nobody has claimed yet.`,
    body,
  });
}

/** The page that says why the list could not be made. */
export function finderErrorPage(failure: FinderFailure, query: FinderQuery): Html {
  const advice =
    failure.status === 429 || failure.status === 502
      ? html`<p>Lists are cached for an hour once they work, so this is usually brief.</p>`
      : html``;
  return layout({
    title: 'Could not find issues',
    description: failure.message,
    body: html`
      <h1>Could not find issues</h1>
      <p class="notice" role="alert">${failure.message}</p>
      ${advice} ${searchForm(query)}
    `,
  });
}

function searchForm(query: FinderQuery): Html {
  return html`<form method="get" action="/u/${query.user}">
    <label>
      Languages
      <input
        type="text"
        name="lang"
        value="${query.lang}"
        placeholder="Your top languages"
        aria-describedby="lang-help"
      />
      <span id="lang-help" class="hint">Up to three, separated by commas, such as Go, Rust.</span>
    </label>
    <label class="check">
      <input type="checkbox" name="all" value="true" ${query.all ? 'checked' : ''} />
      Include repositories unlikely to merge
    </label>
    <button type="submit">Find issues</button>
  </form>`;
}

function issueItem(issue: ScoredIssue, now: number): Html {
  return html`<li>
    <h2><a href="${issue.url}">${issue.title}</a></h2>
    <p class="meta">
      ${issue.repo} #${issue.number}, updated
      <time datetime="${issue.updatedAt}">${timeAgo(Date.parse(issue.updatedAt), now)}</time>
      ${
        issue.labels.length > 0
          ? html`<span class="labels"
              >${issue.labels.map((label) => html`<span class="label">${label}</span>`)}</span
            >`
          : ''
      }
    </p>
    <p class="grade grade-${issue.score.grade}">
      <strong>${GRADE_LABELS[issue.score.grade]}</strong>: ${describeScore(issue.score)}
    </p>
  </li>`;
}

function hiddenNotice(result: FinderResult, query: FinderQuery): Html | string {
  if (result.hidden === 0) {
    return '';
  }
  const issues = result.hidden === 1 ? '1 issue' : `${result.hidden} issues`;
  const params = new URLSearchParams({ ...(query.lang ? { lang: query.lang } : {}), all: 'true' });
  return html`<p class="notice">
    ${issues} from repositories unlikely to merge outside pull requests
    ${result.hidden === 1 ? 'is' : 'are'} hidden.
    <a href="/u/${query.user}?${params.toString()}">Show them too</a>.
  </p>`;
}

/** The numbers behind a grade, in words. */
export function describeScore(score: RepositoryScore): string {
  const { sample, replyRate, medianReplyHours, mergeRate } = score;
  if (sample === 0) {
    return 'no recent pull requests from people outside the project.';
  }
  const pullRequests =
    sample === 1 ? '1 recent outside pull request' : `${sample} recent outside pull requests`;
  const parts = [`replied to ${percent(replyRate)} of ${pullRequests}`];
  if (medianReplyHours !== null) {
    parts.push(`usually ${duration(medianReplyHours)} to the first reply`);
  }
  if (mergeRate !== null) {
    parts.push(`merged ${percent(mergeRate)} of those finished`);
  }
  return `${parts.join(', ')}.`;
}

function percent(rate: number | null): string {
  return `${Math.round((rate ?? 0) * 100)}%`;
}

/** A number of hours, in the unit that reads best. */
export function duration(hours: number): string {
  if (hours < 1) {
    return 'under an hour';
  }
  if (hours < 48) {
    const whole = Math.round(hours);
    return whole === 1 ? '1 hour' : `${whole} hours`;
  }
  return `${Math.round(hours / 24)} days`;
}

/** How long ago a time was, such as "3 days ago". */
export function timeAgo(then: number, now: number): string {
  const hours = (now - then) / (60 * 60 * 1000);
  if (hours < 1) {
    return 'less than an hour ago';
  }
  if (hours < 24) {
    const whole = Math.floor(hours);
    return whole === 1 ? '1 hour ago' : `${whole} hours ago`;
  }
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** Names joined as "A, B and C". */
function listOf(names: readonly string[]): string {
  if (names.length <= 1) {
    return names.join('');
  }
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
}

function apiUrl(query: FinderQuery): string {
  const params = new URLSearchParams({ user: query.user });
  if (query.lang.trim() !== '') {
    params.set('lang', query.lang);
  }
  if (query.all) {
    params.set('all', 'true');
  }
  return `/api/issues?${params.toString()}`;
}
