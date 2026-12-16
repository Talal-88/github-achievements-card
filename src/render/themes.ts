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
  /** The bar of a badge at its highest tier. */
  barDone: string;
  /** The circle behind each badge icon. */
  iconBackground: string;
  /** The lines of the badge icons. */
  icon: string;
}

/**
 * Colors close to GitHub's light theme, so the card sits well in a README. Text has a contrast
 * ratio of at least 4.5:1 with the background, and bars at least 3:1 with their track.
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
} as const satisfies Record<string, Theme>;
