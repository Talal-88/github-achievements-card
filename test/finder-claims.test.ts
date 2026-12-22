import { describe, expect, it } from 'vitest';
import { claimsIssue } from '../src/finder/claims.js';

describe('claimsIssue', () => {
  it.each([
    "I'd like to work on this issue.",
    'I’d like to take this one.',
    'Hi, I would like to work on this',
    "I'd love to take a stab at it!",
    'Can I work on this?',
    'could i take this one please',
    'Please assign this to me',
    'assign me please',
    "I'll take this",
    'I will work on the following issue: add a skip link',
    "I'm on it",
    'I am working on this, PR soon',
    'Still working on it, sorry for the delay',
    '/assign',
    'Thanks!\n/assign @me',
    '@someone has applied to work on this issue as part of the Wave Program.',
    'I applied to work on it yesterday',
  ])('finds a claim in "%s"', (text) => {
    expect(claimsIssue(text)).toBe(true);
  });

  it.each([
    '',
    'This still happens on the latest version.',
    'The assignment operator is wrong here.',
    'A fix would need to change the parser.',
    'See /assignments in the docs',
    'Workflows are working on main again.',
  ])('finds no claim in "%s"', (text) => {
    expect(claimsIssue(text)).toBe(false);
  });
});
