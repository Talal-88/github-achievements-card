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
});
