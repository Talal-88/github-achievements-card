/** A call that a fake fetch received, with its JSON body already parsed. */
export interface FetchCall {
  url: string;
  method: string | undefined;
  headers: Headers;
  body: unknown;
  signal: AbortSignal | null | undefined;
}

export interface FakeFetch {
  fetch: typeof fetch;
  calls: FetchCall[];
}

/**
 * A fetch that answers with the given responses in order and records every call. An Error in the
 * list makes that call fail like a network error. A call after the last response fails too, so a
 * test notices requests it did not expect.
 */
export function fakeFetch(...responses: (Response | Error)[]): FakeFetch {
  const queue = [...responses];
  const calls: FetchCall[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    calls.push({
      url: input instanceof Request ? input.url : String(input),
      method: init?.method,
      headers: new Headers(init?.headers),
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body,
      signal: init?.signal,
    });
    const next = queue.shift();
    if (next === undefined) {
      return Promise.reject(new Error('Unexpected fetch call: the test has no response left.'));
    }
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  };
  return { fetch: fetchFn, calls };
}

/** A JSON response, the way GitHub sends one. */
export function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json; charset=utf-8', ...init.headers },
  });
}
