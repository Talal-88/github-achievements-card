import { describe, expect, it } from 'vitest';
import { isThemeName, THEMES } from '../src/render/themes.js';

/** Relative luminance of a #rrggbb color, as WCAG 2 defines it. */
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two colors, from 1 to 21. */
function contrast(first: string, second: string): number {
  const [lighter = 0, darker = 0] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe.each(Object.entries(THEMES))('the %s theme', (_, theme) => {
  it('has text with a contrast ratio of at least 4.5:1', () => {
    expect(contrast(theme.text, theme.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.muted, theme.background)).toBeGreaterThanOrEqual(4.5);
  });

  it('has bars and icons with a contrast ratio of at least 3:1', () => {
    expect(contrast(theme.bar, theme.track)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme.barDone, theme.track)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme.icon, theme.iconBackground)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme.barDone, theme.iconBackground)).toBeGreaterThanOrEqual(3);
  });
});

describe('contrast, the test helper', () => {
  it('gives 21 for black on white and 1 for a color on itself', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#0969da', '#0969da')).toBe(1);
  });
});

describe('isThemeName', () => {
  it.each(['light', 'dark'])('accepts %s', (name) => {
    expect(isThemeName(name)).toBe(true);
  });

  it.each(['Dark', 'blue', '', 'toString', '__proto__'])('refuses "%s"', (name) => {
    expect(isThemeName(name)).toBe(false);
  });
});
