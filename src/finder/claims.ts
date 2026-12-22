/**
 * Phrases people write when they claim an issue, such as "Can I take this?" or "/assign". Each is
 * a pattern, so a few spellings match: "I'd like to" with a straight or a curly apostrophe, or
 * "I would like to".
 *
 * They lean toward finding a claim. A comment that only asks "Is anyone working on this?" also
 * matches, which hides an issue that may be free. The other way round would suggest an issue that
 * someone is already doing, which wastes more of a newcomer's time.
 */
export const CLAIM_PATTERNS: readonly RegExp[] = [
  /\bI(?:['’]d| would) (?:like|love|want) to (?:work on|take|pick up|tackle|try)\b/i,
  /\b(?:can|could|may) I (?:take|work on|pick up|tackle|try|get assigned)\b/i,
  /\bassign (?:it |this |this issue )?to me\b/i,
  /\bassign me\b/i,
  /\bI(?:['’]ll| will) (?:take|work on|pick up|tackle)\b/i,
  /\b(?:I['’]m|I am) (?:on it|working on (?:it|this))\b/i,
  /\bworking on (?:it|this)\b/i,
  /^\s*\/assign\b/im,
  // Contributor programs post this when someone applies for an issue, such as
  // "@user has applied to work on this issue as part of the ... Program".
  /\b(?:has |have )?applied to work on (?:this|it)\b/i,
];

/** Whether a comment claims the issue it is on. */
export function claimsIssue(comment: string): boolean {
  return CLAIM_PATTERNS.some((pattern) => pattern.test(comment));
}
