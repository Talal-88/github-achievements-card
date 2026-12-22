import { describe, expect, it } from 'vitest';
import {
  assertValidLogin,
  isValidLanguage,
  isValidLogin,
  isValidRepository,
} from '../src/lib/validate.js';

describe('isValidLogin', () => {
  it.each(['Talal-88', 'octocat', 'a', 'A1', 'x'.repeat(39), 'double--hyphen', 'trailing-'])(
    'accepts %s',
    (login) => {
      expect(isValidLogin(login)).toBe(true);
    },
  );

  it.each([
    '',
    '-leading',
    'x'.repeat(40),
    'has space',
    'octocat is:private',
    'author:someone',
    'under_score',
    'dot.name',
    'ünïcode',
    'line\nbreak',
  ])('rejects %j', (login) => {
    expect(isValidLogin(login)).toBe(false);
  });
});

describe('assertValidLogin', () => {
  it('throws a TypeError for an invalid login and nothing for a valid one', () => {
    expect(() => assertValidLogin('octocat')).not.toThrow();
    expect(() => assertValidLogin('octocat is:private')).toThrow(TypeError);
  });
});

describe('isValidLanguage', () => {
  it.each(['TypeScript', 'C++', 'C#', 'Jupyter Notebook', "Ren'Py", 'Objective-C'])(
    'accepts %s',
    (language) => {
      expect(isValidLanguage(language)).toBe(true);
    },
  );

  it.each(['', ' Go', 'Go"', 'Go\\', 'Go language:Rust', 'a'.repeat(41)])(
    'refuses "%s"',
    (language) => {
      expect(isValidLanguage(language)).toBe(false);
    },
  );
});

describe('isValidRepository', () => {
  it.each(['octocat/hello-world', 'a/b', 'vercel/next.js', 'user-1/repo_name', 'a/.github'])(
    'accepts %s',
    (repository) => {
      expect(isValidRepository(repository)).toBe(true);
    },
  );

  it.each(['', 'octocat', 'a/b/c', 'a/b c', 'a/b"', '-a/b', 'a/'])('refuses "%s"', (repository) => {
    expect(isValidRepository(repository)).toBe(false);
  });
});
