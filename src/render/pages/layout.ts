import { createHash } from 'node:crypto';
import { VERSION } from '../../version.js';
import { html, raw, type Html } from './html.js';

export const REPOSITORY_URL = 'https://github.com/Talal-88/github-achievements-card';

/**
 * The one stylesheet, inlined into every page. Colors follow the reader's light or dark setting,
 * text has a contrast ratio of at least 4.5:1, and a test checks the grade colors.
 */
export const STYLES = `
:root {
  color-scheme: light dark;
  --bg: #ffffff; --surface: #f6f8fa; --border: #d1d9e0; --text: #1f2328; --muted: #59636e;
  --link: #0969da; --focus: #0969da;
  --good: #1a7f37; --slow: #9a6700; --unlikely: #cf222e; --unknown: #59636e;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0d1117; --surface: #151b23; --border: #3d444d; --text: #f0f6fc; --muted: #9198a1;
    --link: #4493f8; --focus: #4493f8;
    --good: #3fb950; --slow: #d29922; --unlikely: #f85149; --unknown: #9198a1;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--text); line-height: 1.5;
  font: 16px/1.5 -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif;
}
a { color: var(--link); }
a:focus-visible, button:focus-visible, input:focus-visible, summary:focus-visible {
  outline: 2px solid var(--focus); outline-offset: 2px;
}
.skip { position: absolute; left: -999px; }
.skip:focus { left: 1rem; top: 1rem; background: var(--bg); padding: 0.5rem; }
header, main, footer { max-width: 46rem; margin: 0 auto; padding: 0 1rem; }
header { padding-top: 1rem; padding-bottom: 1rem; border-bottom: 1px solid var(--border); }
header a { color: var(--text); font-weight: 600; text-decoration: none; }
main { padding-top: 1.5rem; padding-bottom: 2rem; }
footer { padding-bottom: 2rem; color: var(--muted); font-size: 0.875rem; }
h1 { font-size: 1.75rem; line-height: 1.25; margin: 0 0 0.5rem; }
h2 { font-size: 1.25rem; margin: 2rem 0 0.5rem; }
.lead, .muted { color: var(--muted); }
form { display: flex; flex-wrap: wrap; gap: 0.75rem 1rem; align-items: center; margin: 1.5rem 0; }
.hint { font-weight: 400; color: var(--muted); }
label { display: flex; flex-direction: column; gap: 0.25rem; font-weight: 600; font-size: 0.875rem; }
label.check { flex-direction: row; align-items: center; font-weight: 400; }
fieldset { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; margin: 0; padding: 0.5rem 0.75rem; border: 1px solid var(--border); border-radius: 6px; }
legend { font-weight: 600; font-size: 0.875rem; padding: 0 0.25rem; }
input[type=text] {
  font: inherit; padding: 0.375rem 0.5rem; min-width: 14rem;
  color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: 6px;
}
button {
  font: inherit; font-weight: 600; padding: 0.375rem 1rem; cursor: pointer;
  color: #ffffff; background: #1f883d; border: 1px solid #1a7f37; border-radius: 6px;
}
ol.issues { list-style: none; padding: 0; margin: 0; }
ol.issues li { padding: 1rem 0; border-top: 1px solid var(--border); }
ol.issues h2 { font-size: 1rem; margin: 0 0 0.25rem; }
.meta { margin: 0; color: var(--muted); font-size: 0.875rem; }
.labels { display: inline; }
.label {
  display: inline-block; padding: 0 0.5rem; margin-right: 0.25rem;
  border: 1px solid var(--border); border-radius: 999px; font-size: 0.75rem;
}
.grade { margin: 0.5rem 0 0; font-size: 0.875rem; }
.grade strong::before {
  content: ''; display: inline-block; width: 0.625rem; height: 0.625rem; margin-right: 0.375rem;
  border-radius: 50%; background: currentColor;
}
.grade-good strong { color: var(--good); }
.grade-slow strong { color: var(--slow); }
.grade-unlikely strong { color: var(--unlikely); }
.grade-unknown strong { color: var(--unknown); }
.notice { padding: 0.75rem 1rem; background: var(--surface); border: 1px solid var(--border); border-radius: 6px; }
pre {
  overflow-x: auto; padding: 1rem; background: var(--surface);
  border: 1px solid var(--border); border-radius: 6px; font-size: 0.8125rem;
}
.card { max-width: 100%; height: auto; }
`;

/** The stylesheet's hash, which the Content-Security-Policy allows instead of any inline style. */
export const STYLES_HASH = `'sha256-${createHash('sha256').update(STYLES).digest('base64')}'`;

/**
 * The style element, built outside the html template so formatting can never add whitespace
 * inside it, which would change the hash and make browsers ignore the styles.
 */
const STYLE_TAG = raw(`<style>${STYLES}</style>`);

export interface PageParts {
  title: string;
  /** A short summary for search engines and link previews. */
  description: string;
  body: Html;
}

/** A whole page: the header, the body in <main>, and the footer. */
export function layout({ title, description, body }: PageParts): Html {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title}</title>
        <meta name="description" content="${description}" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        ${STYLE_TAG}
      </head>
      <body>
        <a class="skip" href="#main">Skip to the content</a>
        <header><a href="/">GitHub achievements card</a></header>
        <main id="main">${body}</main>
        <footer>
          <p>
            This project reads public data through GitHub's API and is not affiliated with GitHub.
            <a href="${REPOSITORY_URL}">Source code</a>, version ${VERSION}.
          </p>
        </footer>
      </body>
    </html>`;
}
