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

// Actions write audit rows; `src/lib/audit.test.ts` tests the real module.
vi.mock('@/lib/audit', () => ({
  auditContext: { run: vi.fn((_context, callback) => callback()) },
  audited: vi.fn((_user, _write, write) => write()),
  recordAudit: vi.fn(),
  recordSystemAudit: vi.fn(),
  snapshot: vi.fn(async () => null),
  toChanges: vi.fn((before, after) => ({ before, after })),
}));

// ♻️ Run cleanup after each test
afterEach(() => {
  cleanup();
  // Rate-limit buckets live in memory for the whole run
  resetRateLimits();
});
