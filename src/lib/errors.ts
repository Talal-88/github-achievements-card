import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import { notFoundPage, serverErrorPage } from '../render/pages/errors.js';

/** The error codes the API answers with. More are added as features arrive. */
export type ErrorCode =
  | 'not_found'
  | 'internal_error'
  | 'invalid_username'
  | 'invalid_language'
  | 'invalid_limit'
  | 'invalid_all'
  | 'user_not_found'
  | 'rate_limited'
  | 'upstream_error';

/** Every error response has this shape, so clients can rely on it. */
export interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
  };
}

export function errorBody(code: ErrorCode, message: string): ErrorBody {
  return { error: { code, message } };
}

/** Whether the request comes from a browser that wants a page rather than JSON. */
function wantsPage(c: Context): boolean {
  return (c.req.header('accept') ?? '').includes('text/html');
}

/** An unknown address: a page for browsers, a JSON error for everything else. */
export const notFound: NotFoundHandler = (c) => {
  if (wantsPage(c)) {
    return c.html(notFoundPage(), 404);
  }
  return c.json(errorBody('not_found', 'Not found'), 404);
};

/** Logs the real error on the server and answers with a generic message, so no internals leak. */
export const onError: ErrorHandler = (err, c) => {
  console.error(err);
  if (wantsPage(c)) {
    return c.html(serverErrorPage(), 500);
  }
  return c.json(errorBody('internal_error', 'Something went wrong. Please try again later.'), 500);
};
