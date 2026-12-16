import { vi } from 'vitest';

// Tests never call the network. Code that talks to GitHub takes fetch as a parameter, and tests
// pass a fake one. Anything that falls back to the real fetch fails here instead of calling out.
const blockedFetch: typeof fetch = () =>
  Promise.reject(new Error('Tests must not call the network. Pass a fake fetch instead.'));

vi.stubGlobal('fetch', blockedFetch);
