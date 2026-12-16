const TAG = /<(\/?)([A-Za-z][\w.:-]*)((?:\s+[\w.:-]+="[^"<]*")*)\s*(\/?)>/y;
const ATTRIBUTE_NAME = /([\w.:-]+)="/g;
const BARE_AMPERSAND = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/;

/**
 * Checks that a card is well-formed XML: one root element, elements that nest and close, quoted
 * and unique attributes, and no bare < or & in text or attribute values. It covers the markup the
 * cards use, which has no comments, CDATA or processing instructions. Throws with the reason.
 */
export function assertWellFormedXml(xml: string): void {
  const open: string[] = [];
  let roots = 0;
  let index = 0;
  while (index < xml.length) {
    const lt = xml.indexOf('<', index);
    const text = xml.slice(index, lt === -1 ? xml.length : lt);
    if (BARE_AMPERSAND.test(text)) {
      throw new Error(`Bare & in text: ${text}`);
    }
    if (open.length === 0 && text.trim() !== '') {
      throw new Error(`Text outside the root element: ${text.trim()}`);
    }
    if (lt === -1) {
      break;
    }
    TAG.lastIndex = lt;
    const match = TAG.exec(xml);
    if (match === null) {
      throw new Error(`Malformed tag at ${lt}: ${xml.slice(lt, lt + 60)}`);
    }
    const [whole, closing, name = '', attributes = '', selfClosing] = match;
    checkAttributes(name, attributes);
    if (closing) {
      const expected = open.pop();
      if (expected !== name || attributes !== '' || selfClosing) {
        throw new Error(`</${name}> does not close <${expected ?? 'nothing'}>`);
      }
    } else {
      if (open.length === 0) {
        roots += 1;
      }
      if (!selfClosing) {
        open.push(name);
      }
    }
    index = lt + whole.length;
  }
  if (open.length > 0) {
    throw new Error(`Unclosed elements: ${open.join(', ')}`);
  }
  if (roots !== 1) {
    throw new Error(`Expected one root element, found ${roots}`);
  }
}

function checkAttributes(element: string, attributes: string): void {
  if (BARE_AMPERSAND.test(attributes)) {
    throw new Error(`Bare & in the attributes of <${element}>`);
  }
  const names = [...attributes.matchAll(ATTRIBUTE_NAME)].map(([, name]) => name);
  if (new Set(names).size !== names.length) {
    throw new Error(`Duplicate attribute in <${element}>`);
  }
}
