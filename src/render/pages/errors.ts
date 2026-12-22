import { html, type Html } from './html.js';
import { layout } from './layout.js';

/** The page for an address that leads nowhere. */
export function notFoundPage(): Html {
  return layout({
    title: 'Page not found',
    description: 'There is no page at this address.',
    body: html`
      <h1>Page not found</h1>
      <p>There is no page at this address. Try the <a href="/">start page</a>.</p>
    `,
  });
}

/** The page for an unexpected error. It never says what went wrong inside. */
export function serverErrorPage(): Html {
  return layout({
    title: 'Something went wrong',
    description: 'Something went wrong. Please try again later.',
    body: html`
      <h1>Something went wrong</h1>
      <p>
        Please try again later. If it keeps happening, the <a href="/">start page</a> may still
        work.
      </p>
    `,
  });
}
