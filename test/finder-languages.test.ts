import { describe, expect, it } from 'vitest';
import { fetchTopLanguages, topLanguages } from '../src/finder/languages.js';
import { createGitHubClient } from '../src/github/client.js';
import { GitHubError } from '../src/github/errors.js';
import type { LanguagesData, RepositoryLanguages } from '../src/github/queries.js';
import { fakeFetch, jsonResponse } from './helpers/fetch.js';
import { fixtureResponse, loadFixture } from './helpers/fixtures.js';

/** A repository with these languages and sizes in bytes. */
function repo(sizes: Record<string, number>): RepositoryLanguages {
  const edges = Object.entries(sizes).map(([name, size]) => ({ size, node: { name } }));
  return { languages: { edges } };
}

function clientAnswering(response: Response) {
  const github = fakeFetch(response);
  return { github, client: createGitHubClient({ token: 'test-token', fetch: github.fetch }) };
}

describe('topLanguages', () => {
  it('adds up the bytes of each language across repositories, the largest first', () => {
    const repositories = [
      repo({ Python: 500, Shell: 20 }),
      repo({ TypeScript: 300, CSS: 50 }),
      repo({ TypeScript: 400, Python: 100 }),
    ];

    expect(topLanguages(repositories)).toEqual(['TypeScript', 'Python', 'CSS']);
    expect(topLanguages(repositories, 1)).toEqual(['TypeScript']);
  });

  it('sorts languages of the same size by name', () => {
    expect(topLanguages([repo({ Rust: 10, Go: 10, C: 10, Zig: 10 })])).toEqual(['C', 'Go', 'Rust']);
  });

  it('gives no languages for no repositories, or repositories without code', () => {
    expect(topLanguages([])).toEqual([]);
    expect(topLanguages([repo({})])).toEqual([]);
  });
});

describe('fetchTopLanguages', () => {
  it('reads a real recorded response', async () => {
    const recorded = loadFixture('languages');
    const data = (recorded.body as { data: LanguagesData }).data;
    const { github, client } = clientAnswering(fixtureResponse('languages'));

    const result = await fetchTopLanguages(client, String(recorded.variables.login));

    expect(result).toEqual({
      login: data.user?.login,
      languages: topLanguages(data.user?.repositories.nodes ?? []),
    });
    expect(result.languages.length).toBeLessThanOrEqual(3);
    expect(github.calls[0]?.body).toMatchObject({ variables: recorded.variables });
  });

  it('costs 1 point of the rate limit, as recorded', () => {
    const { body } = loadFixture('languages');

    expect((body as { data: LanguagesData }).data.rateLimit?.cost).toBe(1);
  });

  it('reports an unknown user as not found', async () => {
    const data: LanguagesData = { user: null, rateLimit: null };
    const { client } = clientAnswering(jsonResponse({ data }));

    const error = await fetchTopLanguages(client, 'octocat').catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(GitHubError);
    expect(error).toHaveProperty('kind', 'not_found');
  });

  it('refuses an invalid login before calling GitHub', async () => {
    const { github, client } = clientAnswering(jsonResponse({}));

    await expect(fetchTopLanguages(client, 'octocat language:x')).rejects.toThrow(TypeError);
    expect(github.calls).toHaveLength(0);
  });
});
