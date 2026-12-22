import { describe, expect, it } from 'vitest';
import { isThemeName, THEMES } from '../src/render/themes.js';
import { contrast } from './helpers/contrast.js';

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
