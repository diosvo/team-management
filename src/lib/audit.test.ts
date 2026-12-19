import { Action, AuditVerb, Resource } from '@/utils/enum';

import { insertAuditLog, selectAuditSnapshot } from '@/db/audit';
import { MOCK_USER } from '@/test/mocks/user';

import {
  auditContext,
  audited,
  recordAudit,
  recordSystemAudit,
  snapshot,
  toChanges,
} from './audit';

// The setup file mocks this module for every action test.
vi.unmock('@/lib/audit');

vi.mock('@/db/audit', () => ({
  insertAuditLog: vi.fn(),
  selectAuditSnapshot: vi.fn(),
}));

describe('toChanges', () => {
  test('keeps only the fields that differ', () => {
    expect(
      toChanges(
        { name: 'Old', email: 'a@b.c', updated_at: 1 },
        { name: 'New', email: 'a@b.c', updated_at: 2 },
      ),
    ).toEqual({ name: ['Old', 'New'] });
  });

  test('reads a create as null before and a delete as null after', () => {
    expect(toChanges(null, { name: 'New' })).toEqual({ name: [null, 'New'] });
    expect(toChanges({ name: 'Old' })).toEqual({ name: ['Old', null] });
  });

  test('compares an update only on the fields it sent', () => {
    expect(toChanges({ name: 'Old', address: 'A' }, { name: 'New' })).toEqual({
      name: ['Old', 'New'],
    });
  });

  test('compares nested values by content', () => {
    expect(toChanges({ tags: ['a'] }, { tags: ['a'] })).toBeNull();
  });

  test('strips secrets, at any depth', () => {
    expect(
      toChanges(null, {
        name: 'A',
        password: 'x',
        reset_token: 'y',
        accounts: [{ provider: 'email', passwordHash: 'z' }],
      }),
    ).toEqual({
      name: [null, 'A'],
      accounts: [null, [{ provider: 'email' }]],
    });
  });

  test('returns null when nothing changed', () => {
    expect(toChanges()).toBeNull();
  });
});

describe('recordAudit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('writes the actor, the entry and the request context', async () => {
    const context = { request_id: 'req-1', session_id: 'ses-1', ip: '1.2.3.4' };

    await auditContext.run(context, () =>
      recordAudit(
        { ...MOCK_USER, is_captain: true },
        { resource: Resource.MATCHES, action: Action.DELETE, target_id: 'm-1' },
      ),
    );

    expect(insertAuditLog).toHaveBeenCalledWith({
      team_id: MOCK_USER.team_id,
      actor_id: MOCK_USER.id,
      actor_type: 'user',
      actor_role: MOCK_USER.role,
      actor_is_captain: true,
      action: 'matches.delete',
      target_id: 'm-1',
      ...context,
    });
  });

  test('joins every action a denied attempt needed', async () => {
    await recordAudit(MOCK_USER, {
      resource: Resource.MATCHES,
      action: [Action.EDIT, Action.DELETE],
    });

    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'matches.edit+delete' }),
    );
  });

  test('works outside a request context', async () => {
    await recordAudit(MOCK_USER, {
      resource: Resource.MATCHES,
      action: Action.DELETE,
    });

    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        actor_is_captain: false,
        request_id: undefined,
        session_id: undefined,
        ip: undefined,
      }),
    );
  });

  test('logs and swallows a failed write', async () => {
    const error = new Error('down');
    vi.mocked(insertAuditLog).mockRejectedValueOnce(error);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      recordAudit(MOCK_USER, {
        resource: Resource.MATCHES,
        action: Action.DELETE,
      }),
    ).resolves.toBeUndefined();

    expect(log).toHaveBeenCalledWith(
      '[audit] could not record matches.delete',
      error,
    );
    log.mockRestore();
  });
});

describe('recordSystemAudit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('writes a row with no actor, tagged as the system', async () => {
    await recordSystemAudit({
      team_id: 'team-1',
      resource: Resource.REPORTS,
      action: AuditVerb.RUN,
      target_id: 's-1',
    });

    expect(insertAuditLog).toHaveBeenCalledWith({
      team_id: 'team-1',
      actor_id: null,
      actor_type: 'system',
      action: 'reports.run',
      target_id: 's-1',
      request_id: expect.any(String),
    });
  });

  test('defaults to no team and keeps the request it runs in', async () => {
    await auditContext.run({ request_id: 'req-1' }, () =>
      recordSystemAudit({
        resource: Resource.AUDIT_LOGS,
        action: AuditVerb.PRUNE,
      }),
    );

    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ team_id: null, request_id: 'req-1' }),
    );
  });

  test('logs and swallows a failed write', async () => {
    vi.mocked(insertAuditLog).mockRejectedValueOnce(new Error('down'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      recordSystemAudit({
        resource: Resource.REPORTS,
        action: AuditVerb.EXPIRE,
      }),
    ).resolves.toBeUndefined();

    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe('snapshot', () => {
  const args = [{}, {}, 'id-1', 'team-1'] as unknown as Parameters<typeof snapshot>;

  test('returns the row', async () => {
    vi.mocked(selectAuditSnapshot).mockResolvedValue({ name: 'A' });

    await expect(snapshot(...args)).resolves.toEqual({ name: 'A' });
    expect(selectAuditSnapshot).toHaveBeenCalledWith(...args);
  });

  test('returns null when the row is missing or the read fails', async () => {
    vi.mocked(selectAuditSnapshot).mockResolvedValueOnce(undefined);
    await expect(snapshot(...args)).resolves.toBeNull();

    vi.mocked(selectAuditSnapshot).mockRejectedValueOnce(new Error('down'));
    await expect(snapshot(...args)).resolves.toBeNull();
  });
});

describe('audited', () => {
  const table = {} as never;
  const column = { name: 'location_id' } as never;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('records a create with the values it set', async () => {
    const write = vi.fn().mockResolvedValue('done');

    await expect(
      audited(
        MOCK_USER,
        {
          resource: Resource.LOCATIONS,
          table,
          column,
          id: '',
          values: { name: 'A' },
        },
        write,
      ),
    ).resolves.toBe('done');

    expect(selectAuditSnapshot).not.toHaveBeenCalled();
    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'locations.create',
        target_id: null,
        changes: { name: [null, 'A'] },
      }),
    );
  });

  test.each([
    ['rows', [{ location_id: 'l-9' }]],
    ['one row', { location_id: 'l-9' }],
  ])('keeps the key a create returned as %s', async (_, returned) => {
    await audited(
      MOCK_USER,
      { resource: Resource.LOCATIONS, table, column, id: null },
      vi.fn().mockResolvedValue(returned),
    );

    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ target_id: 'l-9' }),
    );
  });

  test('records an update against the row it replaced', async () => {
    vi.mocked(selectAuditSnapshot).mockResolvedValue({ name: 'A', x: 1 });

    await audited(
      MOCK_USER,
      {
        resource: Resource.LOCATIONS,
        table,
        column,
        id: 'l-1',
        values: { name: 'B' },
      },
      vi.fn(),
    );

    expect(selectAuditSnapshot).toHaveBeenCalledWith(
      table,
      column,
      'l-1',
      MOCK_USER.team_id,
    );
    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'locations.edit',
        target_id: 'l-1',
        changes: { name: ['A', 'B'] },
      }),
    );
  });

  test('records a delete with the whole row it removed', async () => {
    vi.mocked(selectAuditSnapshot).mockResolvedValue({ name: 'A' });

    await audited(
      MOCK_USER,
      { resource: Resource.LOCATIONS, table, column, id: 'l-1' },
      vi.fn(),
    );

    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'locations.delete',
        changes: { name: ['A', null] },
      }),
    );
  });

  test('takes an explicit action', async () => {
    await audited(
      MOCK_USER,
      {
        resource: Resource.TRAINING,
        action: AuditVerb.PUBLISH,
        table,
        column,
        id: 's-1',
      },
      vi.fn(),
    );

    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'training.publish' }),
    );
  });

  test('keeps the team rule version it was judged against', async () => {
    const rule_version = new Date('2026-11-01T00:00:00Z');

    await audited(
      MOCK_USER,
      {
        resource: Resource.ATTENDANCE,
        table,
        column,
        id: 'a-1',
        rule_version,
      },
      vi.fn(),
    );

    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ rule_version }),
    );
  });

  test('records nothing when the write fails', async () => {
    await expect(
      audited(
        MOCK_USER,
        { resource: Resource.LOCATIONS, table, column, id: 'l-1' },
        vi.fn().mockRejectedValue(new Error('fk')),
      ),
    ).rejects.toThrow('fk');

    expect(insertAuditLog).not.toHaveBeenCalled();
  });
});
