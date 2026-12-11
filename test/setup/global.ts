import '@testing-library/jest-dom';

import { cleanup } from '@testing-library/react';
import { toHaveNoViolations } from 'jest-axe';
import { afterEach } from 'vitest';

import { resetRateLimits } from '@/lib/rate-limit';

// ⭕️ Global mocks or setup here
expect.extend(toHaveNoViolations);

vi.mock('@/db/pg-error', () => ({
  getDbErrorMessage: vi.fn(),
}));

// ♻️ Run cleanup after each test
afterEach(() => {
  cleanup();
  // Rate-limit buckets live in memory for the whole run
  resetRateLimits();
});
