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

/**
 * GitHub language names, such as "C++", "C#", "Jupyter Notebook" or "Ren'Py": letters, digits,
 * spaces and a few signs, up to 40 characters. Quotes and backslashes cannot get through, so a
 * name cannot end the quoted language qualifier it goes into.
 */
const LANGUAGE_PATTERN = /^[a-z\d][a-z\d+#.' -]{0,39}$/i;

/** Whether a string can be a GitHub language name. */
export function isValidLanguage(value: string): boolean {
  return LANGUAGE_PATTERN.test(value);
}

/** A repository as owner/name, with the characters GitHub allows in each part. */
const REPOSITORY_PATTERN = /^[a-z\d][a-z\d-]{0,38}\/[a-z\d._-]{1,100}$/i;

/** Whether a string can be a repository as owner/name. */
export function isValidRepository(value: string): boolean {
  return REPOSITORY_PATTERN.test(value);
}
