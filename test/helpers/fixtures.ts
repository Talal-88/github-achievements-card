import { readFileSync } from 'node:fs';
import { jsonResponse } from './fetch.js';

/** A real GitHub response, saved by scripts/record-fixtures.ts. */
export interface Fixture {
  recordedAt: string;
  variables: Record<string, unknown>;
  status: number;
  body: unknown;
}

export function loadFixture(name: string): Fixture {
  const text = readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8');
  return JSON.parse(text) as Fixture;
}

/** The recorded response as a Response, for a fake fetch to send back. */
export function fixtureResponse(name: string): Response {
  const { status, body } = loadFixture(name);
  return jsonResponse(body, { status });
}
