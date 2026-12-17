/** The colors of a card. */
export interface Theme {
  background: string;
  border: string;
  /** The username, badge names and tier names. */
  text: string;
  /** Secondary text, such as the counts. */
  muted: string;
  /** The empty part of a progress bar. */
  track: string;
  /** The filled part of a progress bar. */
  bar: string;
  /** The bar of a badge at its highest tier, and the icon of a one-time badge likely earned. */
  barDone: string;
  /** The circle behind each badge icon. */
  iconBackground: string;
  /** The lines of the badge icons. */
  icon: string;
}

/**
 * Colors close to GitHub's light and dark themes, so the card sits well in a README. Text has a
 * contrast ratio of at least 4.5:1 with the background, and bars and icons at least 3:1 with what
 * is behind them. A test checks both.
 */
export const THEMES = {
  light: {
    background: '#ffffff',
    border: '#d1d9e0',
    text: '#1f2328',
    muted: '#59636e',
    track: '#e6eaef',
    bar: '#0969da',
    barDone: '#9a6700',
    iconBackground: '#f6f8fa',
    icon: '#59636e',
  },
  dark: {
    background: '#0d1117',
    border: '#3d444d',
    text: '#f0f6fc',
    muted: '#9198a1',
    track: '#262c36',
    bar: '#4493f8',
    barDone: '#d29922',
    iconBackground: '#151b23',
    icon: '#9198a1',
  },
} as const satisfies Record<string, Theme>;

export type ThemeName = keyof typeof THEMES;

/** Whether a string names a theme. Inherited object keys such as "toString" do not count. */
export function isThemeName(value: string): value is ThemeName {
  return Object.hasOwn(THEMES, value);
}
