import { describe, expect, it } from 'vitest';
import { escapeXml, truncate } from '../src/render/xml.js';
import { assertWellFormedXml } from './helpers/xml.js';

describe('escapeXml', () => {
  it('escapes the five XML special characters', () => {
    expect(escapeXml(`<a href="x">Tom & Jerry's</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;',
    );
  });

  it('drops characters that XML does not allow', () => {
    expect(escapeXml('a\u0000b\u0008c\u001fd￿e')).toBe('abcde');
  });

  it('drops unpaired surrogates', () => {
    expect(escapeXml('a\ud800b\udc00c')).toBe('abc');
  });

  it('keeps tabs, new lines, accents and characters outside the basic plane', () => {
    expect(escapeXml('a\tb\nc é 𝄞')).toBe('a\tb\nc é 𝄞');
  });
});

describe('truncate', () => {
  it('leaves short text alone', () => {
    expect(truncate('octocat', 7)).toBe('octocat');
  });

  it('cuts long text and ends it with an ellipsis', () => {
    expect(truncate('abcdefghij', 5)).toBe('abcd…');
  });

  it('counts a character outside the basic plane as one character', () => {
    expect(truncate('𝄞𝄞𝄞𝄞', 3)).toBe('𝄞𝄞…');
  });
});

describe('assertWellFormedXml, the test helper', () => {
  it.each([
    ['an unclosed element', '<svg><text>hi</svg>'],
    ['a bare ampersand', '<svg><text>a & b</text></svg>'],
    ['an unquoted attribute', '<svg width=10></svg>'],
    ['a duplicate attribute', '<svg x="1" x="2"></svg>'],
    ['two root elements', '<svg></svg><svg></svg>'],
    ['text outside the root', 'hello<svg></svg>'],
  ])('rejects %s', (_, xml) => {
    expect(() => assertWellFormedXml(xml)).toThrow();
  });

  it('accepts escaped text and self-closing elements', () => {
    expect(() => {
      assertWellFormedXml('<svg a="1"><rect/><text>a &amp; b &lt; c</text></svg>\n');
    }).not.toThrow();
  });
});
