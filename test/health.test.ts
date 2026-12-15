import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import app from '../src/index.js';
import { VERSION } from '../src/version.js';

describe('GET /health', () => {
  it('reports ok with the app version', async () => {
    const res = await app.request('/health');

    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(body).toEqual({ status: 'ok', version: VERSION });
  });

  it('is never cached', async () => {
    const res = await app.request('/health');

    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('VERSION', () => {
  it('matches the version in package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version: string;
    };

    expect(VERSION).toBe(pkg.version);
  });
});
