import { selectAuditLogs } from '@/db/audit';
import { MOCK_AUDIT_RANGE as range } from '@/test/mocks/audit';
import {
  mockWithResource,
  mockWithResourceAction,
  resetMockAuthUser,
  setMockAuthUser,
} from '@/test/mocks/auth';
import {
  MOCK_CAPTAIN as CAPTAIN,
  MOCK_SUPER_ADMIN as ADMIN,
  MOCK_USER,
} from '@/test/mocks/user';

import { getAuditLogs } from './audit-log';

vi.mock('./auth', () => ({ withResource: mockWithResource }));

vi.mock('@/db/audit', () => ({
  selectAuditLogs: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(selectAuditLogs).mockClear();
  vi.mocked(selectAuditLogs).mockResolvedValue([]);
});

afterEach(() => {
  resetMockAuthUser();
});

describe('getAuditLogs', () => {
  test('is gated by the audit-logs view permission', () => {
    expect(mockWithResource).toHaveBeenCalledWith('audit-logs');
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['view'],
      expect.objectContaining({ name: 'list' }),
    );
  });

  test('reads every row for a super admin', async () => {
    setMockAuthUser(ADMIN);

    await expect(getAuditLogs(range)).resolves.toEqual([]);
    expect(selectAuditLogs).toHaveBeenCalledWith(null, range);
  });

  test('keeps any other role to its own team', async () => {
    setMockAuthUser(CAPTAIN);

    await getAuditLogs(range);
    expect(selectAuditLogs).toHaveBeenCalledWith([MOCK_USER.team_id], range);
  });
});
