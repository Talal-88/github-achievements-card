const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

/** Whether a code point may appear in an XML 1.0 document at all, even escaped. */
function isXmlChar(code: number): boolean {
  return (
    code === 0x9 ||
    code === 0xa ||
    code === 0xd ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff)
  );
}

/**
 * Makes text safe to put in an SVG, in an element or an attribute value. It escapes the five
 * special characters and drops the characters XML does not allow at all, such as control
 * characters and unpaired surrogates, which would stop the whole image from loading.
 */
export function escapeXml(value: string): string {
  let safe = '';
  for (const char of value) {
    if (isXmlChar(char.codePointAt(0) ?? 0)) {
      safe += ESCAPES[char] ?? char;
    }
  }
  return safe;
}

/** Shortens text to at most `max` characters, ending with an ellipsis when it was cut. */
export function truncate(value: string, max: number): string {
  const chars = [...value];
  return chars.length <= max ? value : `${chars.slice(0, max - 1).join('')}…`;
}
