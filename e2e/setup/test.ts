import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

const randomIp = () =>
  `10.${Array.from({ length: 3 }, () => Math.floor(Math.random() * 254) + 1).join('.')}`;

// Sign-in is rate limited per client IP, so every test comes from its own
export const test = base.extend({
  extraHTTPHeaders: async ({}, use) => {
    await use({ 'x-forwarded-for': randomIp() });
  },
});
