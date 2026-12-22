import { html as honoHtml, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';

export { raw };
export type Html = HtmlEscapedString;

/**
 * Hono's html template tag, which escapes every value put into it. It only returns a promise when
 * a value is one, and the pages never put promises in, so this gives the string straight away.
 */
export function html(strings: TemplateStringsArray, ...values: unknown[]): Html {
  return honoHtml(strings, ...values) as Html;
}
