import type { NextRequest } from 'next/server';

import { AuditVerb, Resource } from '@/utils/enum';

import { recordSystemAudit } from '@/lib/audit';
import { isAuthorizedCron } from '@/lib/request';

import { deleteAuditLogs } from '@/db/audit';

import { GET } from './route';

vi.mock('@/db/audit', () => ({ deleteAuditLogs: vi.fn() }));
vi.mock('@/lib/request', () => ({ isAuthorizedCron: vi.fn() }));

const createRequest = (): NextRequest =>
  ({ headers: new Headers() }) as unknown as NextRequest;

const NO_PARAMS = { params: Promise.resolve({}) };

describe('GET /api/audit-logs/retention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: new Date('2026-12-15T02:00:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('returns 401 when the request is not an authorized cron call', async () => {
    vi.mocked(isAuthorizedCron).mockReturnValue(false);

    const response = await GET(createRequest(), NO_PARAMS);

    expect(response.status).toBe(401);
    expect(deleteAuditLogs).not.toHaveBeenCalled();
  });

  test('deletes rows older than 1 year', async () => {
    vi.mocked(isAuthorizedCron).mockReturnValue(true);
    vi.mocked(deleteAuditLogs).mockResolvedValue(4);

    const response = await GET(createRequest(), NO_PARAMS);

    expect(deleteAuditLogs).toHaveBeenCalledWith(
      new Date('2025-12-15T02:00:00Z'),
    );
    await expect(response.json()).resolves.toEqual({ deleted: 4 });
    expect(recordSystemAudit).toHaveBeenCalledWith({
      resource: Resource.AUDIT_LOGS,
      action: AuditVerb.PRUNE,
      changes: { deleted: [null, 4] },
    });
  });

  test('records nothing when no row was old enough', async () => {
    vi.mocked(isAuthorizedCron).mockReturnValue(true);
    vi.mocked(deleteAuditLogs).mockResolvedValue(0);

    await GET(createRequest(), NO_PARAMS);

    expect(recordSystemAudit).not.toHaveBeenCalled();
  });
});
