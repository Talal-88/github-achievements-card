import { expect, it } from 'vitest';

it('fails any real network call', async () => {
  await expect(fetch('https://api.github.com/graphql')).rejects.toThrow(
    'Tests must not call the network',
  );
});
