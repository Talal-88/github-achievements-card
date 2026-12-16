/**
 * GitHub usernames are up to 39 letters, digits and hyphens, and start with a letter or digit.
 * This pattern is a little looser than GitHub's rules for new accounts, which also forbid a
 * trailing hyphen and two hyphens in a row, so no real account is refused by mistake. What matters
 * for safety is that only letters, digits and hyphens get through, so a username cannot add
 * qualifiers to a search query.
 */
const LOGIN_PATTERN = /^[a-z\d][a-z\d-]{0,38}$/i;

/** Whether a string can be a GitHub username. */
export function isValidLogin(value: string): boolean {
  return LOGIN_PATTERN.test(value);
}

/** Throws a TypeError for anything that cannot be a GitHub username. */
export function assertValidLogin(value: string): void {
  if (!isValidLogin(value)) {
    throw new TypeError(`"${value}" is not a valid GitHub username.`);
  }
}
