import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../src/index.js';
import { onError } from '../src/lib/errors.js';

describe('unknown routes', () => {
  it('answer 404 with a JSON error body', async () => {
    const res = await app.request('/no-such-route');

    expect(res.status).toBe(404);
    const body: unknown = await res.json();
    expect(body).toEqual({ error: { code: 'not_found', message: 'Not found' } });
  });

  it('answer 404 with a page for browsers, with security headers', async () => {
    const res = await app.request('/no-such-page', { headers: { accept: 'text/html,*/*' } });

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toMatch(/^text\/html/);
    expect(await res.text()).toContain('<h1>Page not found</h1>');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('security headers', () => {
  it('come with the API and the health check', async () => {
    for (const path of ['/health', '/api/issues']) {
      const res = await app.request(path);

      expect(res.headers.get('content-security-policy'), path).toContain("frame-ancestors 'none'");
      expect(res.headers.get('x-content-type-options'), path).toBe('nosniff');
    }
  });

  it('leave the card its own policy for an SVG', async () => {
    const res = await app.request('/api/card');

    expect(res.headers.get('content-security-policy')).toBe(
      "default-src 'none'; style-src 'unsafe-inline'",
    );
  });
});

describe('unexpected errors', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('answer 500 with a generic message and log the real error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = new Hono();
    broken.get('/boom', () => {
      throw new Error('database password is hunter2');
    });
    broken.onError(onError);

    const res = await broken.request('/boom');

    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ error: { code: 'internal_error' } });
    expect(text).not.toContain('hunter2');
    expect(log).toHaveBeenCalledOnce();
  });

  it('answer browsers with a page that hides the real error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = new Hono();
    broken.get('/boom', () => {
      throw new Error('database password is hunter2');
    });
    broken.onError(onError);

    const res = await broken.request('/boom', { headers: { accept: 'text/html' } });

    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).toContain('<h1>Something went wrong</h1>');
    expect(text).not.toContain('hunter2');
  });
});
