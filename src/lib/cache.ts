/**
 * How long a response may be kept, and by whom. Vercel's CDN follows Vercel-CDN-Cache-Control and
 * does not pass it on, so browsers and GitHub's image proxy only see Cache-Control. The two are
 * kept apart because Vercel removes s-maxage from a Cache-Control header that it caches by.
 */
export interface CachePolicy {
  /** Cache-Control, for browsers and GitHub's image proxy. */
  browser: string;
  /** Vercel-CDN-Cache-Control, for Vercel's CDN only. */
  cdn: string;
}

/**
 * A card stays fresh on the CDN for 6 hours. For 24 hours after that, the CDN still serves it
 * while it gets a new one in the background. Browsers and GitHub's image proxy keep it for 1 hour.
 */
export const CARD_CACHE: CachePolicy = {
  browser: 'public, max-age=3600',
  cdn: 'max-age=21600, stale-while-revalidate=86400',
};

/**
 * A list of issues stays fresh on the CDN for 1 hour, and for 3 hours after that the CDN still
 * serves it while it gets a new one in the background. Issues get claimed quickly, so browsers
 * check again every time.
 */
export const ISSUES_CACHE: CachePolicy = {
  browser: 'public, max-age=0, must-revalidate',
  cdn: 'max-age=3600, stale-while-revalidate=10800',
};

/**
 * An error card stays on the CDN for 5 minutes, so a failing request does not reach GitHub on
 * every view and the error clears soon after the problem does. Browsers and GitHub's image proxy
 * check again every time.
 */
export const ERROR_CACHE: CachePolicy = {
  browser: 'public, max-age=0, must-revalidate',
  cdn: 'max-age=300',
};

/**
 * A page that needs nothing from GitHub, such as the start page. Browsers keep it for an hour and
 * the CDN for a day. A new deployment clears the CDN, so it never outlives the version it shows.
 */
export const PAGE_CACHE: CachePolicy = {
  browser: 'public, max-age=3600',
  cdn: 'max-age=86400',
};
