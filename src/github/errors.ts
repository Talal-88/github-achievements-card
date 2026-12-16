/**
 * What went wrong when the app talked to GitHub, sorted into the cases a route has to tell apart:
 *
 * - `not_found`: the user or other object asked for does not exist.
 * - `rate_limited`: GitHub's rate limit is reached, or the client stopped early to keep its reserve.
 * - `bad_credentials`: GitHub rejected the token. It may be wrong, expired or revoked.
 * - `upstream`: GitHub failed, did not answer in time or sent something unexpected.
 */
export type GitHubErrorKind = 'not_found' | 'rate_limited' | 'bad_credentials' | 'upstream';

export interface GitHubErrorDetails {
  /** The HTTP status, when GitHub answered. */
  status?: number;
  /** For rate limits: how many seconds to wait before trying again. */
  retryAfterSeconds?: number;
  /** For GraphQL errors: the path of the field that failed, such as `['user']`. */
  path?: readonly (string | number)[];
  /** The original error, if there was one. */
  cause?: unknown;
}

export class GitHubError extends Error {
  override readonly name = 'GitHubError';
  readonly kind: GitHubErrorKind;
  readonly status: number | undefined;
  readonly retryAfterSeconds: number | undefined;
  readonly path: readonly (string | number)[] | undefined;

  constructor(kind: GitHubErrorKind, message: string, details: GitHubErrorDetails = {}) {
    super(message, 'cause' in details ? { cause: details.cause } : undefined);
    this.kind = kind;
    this.status = details.status;
    this.retryAfterSeconds = details.retryAfterSeconds;
    this.path = details.path;
  }
}
