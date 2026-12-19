import type { NextRequest } from 'next/server';

import { AuditVerb, Resource } from '@/utils/enum';

import { recordSystemAudit } from '@/lib/audit';
import { isAuthorizedCron } from '@/lib/request';
import { deleteFile } from '@/lib/storage';

import { selectExpiredReports, updateExpiredReports } from '@/db/report';

import { GET } from './route';

vi.mock('@/db/report', () => ({
  selectExpiredReports: vi.fn(),
  updateExpiredReports: vi.fn(),
}));
vi.mock('@/lib/storage', () => ({ deleteFile: vi.fn() }));
vi.mock('@/lib/request', () => ({ isAuthorizedCron: vi.fn() }));

const createRequest = (): NextRequest =>
  ({ headers: new Headers() }) as unknown as NextRequest;

const NO_PARAMS = { params: Promise.resolve({}) };

describe('GET /api/reports/retention', () => {
  const mockIsAuthorizedCron = vi.mocked(isAuthorizedCron);
  const mockFetchExpired = vi.mocked(selectExpiredReports);
  const mockDeleteFile = vi.mocked(deleteFile);
  const mockMarkExpired = vi.mocked(updateExpiredReports);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('returns 401 when the request is not an authorized cron call', async () => {
    mockIsAuthorizedCron.mockReturnValue(false);

    const response = await GET(createRequest(), NO_PARAMS);

    expect(response.status).toBe(401);
    expect(mockFetchExpired).not.toHaveBeenCalled();
  });

  test('purges nothing when there are no expired reports', async () => {
    mockIsAuthorizedCron.mockReturnValue(true);
    mockFetchExpired.mockResolvedValue([]);

    const response = await GET(createRequest(), NO_PARAMS);
    const body = await response.json();

    expect(body).toEqual({ purged: 0 });
    expect(mockMarkExpired).not.toHaveBeenCalled();
  });

  test('deletes blobs and marks only the successfully deleted reports expired', async () => {
    mockIsAuthorizedCron.mockReturnValue(true);
    mockFetchExpired.mockResolvedValue([
      { report_id: '1', team_id: 'team-1', pathname: 'reports/1.pdf' },
      { report_id: '2', team_id: 'team-1', pathname: 'reports/2.pdf' },
    ] as never);
    mockDeleteFile
      .mockResolvedValueOnce(undefined as never)
      .mockRejectedValueOnce(new Error('blob not found'));

    const response = await GET(createRequest(), NO_PARAMS);
    const body = await response.json();

    expect(mockDeleteFile).toHaveBeenCalledWith('reports/1.pdf');
    expect(mockDeleteFile).toHaveBeenCalledWith('reports/2.pdf');
    expect(mockMarkExpired).toHaveBeenCalledWith(['1']);
    expect(recordSystemAudit).toHaveBeenCalledTimes(1);
    expect(recordSystemAudit).toHaveBeenCalledWith({
      team_id: 'team-1',
      resource: Resource.REPORTS,
      action: AuditVerb.EXPIRE,
      target_id: '1',
    });
    expect(body).toEqual({ purged: 1 });
  });
});
