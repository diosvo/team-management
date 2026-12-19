import { between, desc, eq, inArray, lt } from 'drizzle-orm';

import { AUDIT_LOG_LIMIT } from '@/utils/constants';

import db from '@/drizzle';
import { AuditLogTable, TeamTable, UserTable } from '@/drizzle/schema';

import {
  deleteAuditLogs,
  insertAuditLog,
  selectAuditLogs,
  selectAuditSnapshot,
} from './audit';

vi.mock('@/drizzle', () => ({
  default: {
    insert: vi.fn(),
    select: vi.fn(),
    selectDistinct: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@/drizzle/schema', () => ({
  AuditLogTable: {
    audit_id: 'audit_id',
    team_id: 'team_id',
    actor_id: 'actor_id',
    occurred_at: 'occurred_at',
  },
  TeamTable: { team_id: 'team_id', name: 'name' },
  UserTable: { id: 'id', name: 'name' },
}));

const STEPS = [
  'from',
  'leftJoin',
  'innerJoin',
  'where',
  'orderBy',
  'limit',
  'values',
];

/** A query builder whose every step returns itself and which awaits to `result`. */
function chain(result: unknown, reject = false) {
  const builder: Record<string, unknown> = {
    then: (
      resolve: (value: unknown) => unknown,
      fail: (e: unknown) => unknown,
    ) =>
      (reject ? Promise.reject(result) : Promise.resolve(result)).then(
        resolve,
        fail,
      ),
  };
  for (const step of STEPS) builder[step] = vi.fn(() => builder);
  return builder as Record<string, ReturnType<typeof vi.fn>>;
}

describe('audit data', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('insertAuditLog inserts the entry', async () => {
    const query = chain(undefined);
    vi.mocked(db.insert).mockReturnValue(query as never);

    await insertAuditLog({ action: 'matches.delete' });

    expect(db.insert).toHaveBeenCalledWith(AuditLogTable);
    expect(query.values).toHaveBeenCalledWith({
      action: 'matches.delete',
    });
  });

  describe('selectAuditLogs', () => {
    const range = { from: '2026-12-01', to: '2026-12-15' };

    test("reads the teams' newest rows in the range with the actor's name", async () => {
      const rows = [{ audit_id: 'a-1' }];
      const query = chain(rows);
      vi.mocked(db.select).mockReturnValue(query as never);

      await expect(selectAuditLogs(['team-1'], range)).resolves.toEqual(rows);

      expect(query.leftJoin).toHaveBeenCalledWith(
        UserTable,
        eq(UserTable.id, AuditLogTable.actor_id),
      );
      expect(query.leftJoin).toHaveBeenCalledWith(
        TeamTable,
        eq(TeamTable.team_id, AuditLogTable.team_id),
      );
      expect(inArray).toHaveBeenCalledWith(AuditLogTable.team_id, ['team-1']);
      expect(between).toHaveBeenCalledWith(
        expect.anything(),
        range.from,
        range.to,
      );
      expect(query.orderBy).toHaveBeenCalledWith(
        desc(AuditLogTable.occurred_at),
      );
      expect(query.limit).toHaveBeenCalledWith(AUDIT_LOG_LIMIT);
    });

    test('returns no rows when the read fails', async () => {
      vi.mocked(db.select).mockReturnValue(
        chain(new Error('down'), true) as never,
      );

      await expect(selectAuditLogs(['team-1'], range)).resolves.toEqual([]);
    });

    test('reads every team when no team is given', async () => {
      vi.mocked(db.select).mockReturnValue(chain([]) as never);

      await selectAuditLogs(null, range);

      expect(inArray).not.toHaveBeenCalled();
    });
  });

  describe('deleteAuditLogs', () => {
    const cutoff = new Date('2025-12-15T00:00:00Z');

    test('deletes rows before the cutoff and returns the count', async () => {
      const query = chain({ rowCount: 3 });
      vi.mocked(db.delete).mockReturnValue(query as never);

      await expect(deleteAuditLogs(cutoff)).resolves.toBe(3);
      expect(lt).toHaveBeenCalledWith(AuditLogTable.occurred_at, cutoff);
    });

    test('returns 0 when the driver gives no count', async () => {
      vi.mocked(db.delete).mockReturnValue(chain({ rowCount: null }) as never);

      await expect(deleteAuditLogs(cutoff)).resolves.toBe(0);
    });
  });

  test('selectAuditSnapshot reads one row by its key', async () => {
    const query = chain([{ name: 'A' }]);
    vi.mocked(db.select).mockReturnValue(query as never);
    const table = {} as never;
    const column = 'location_id' as never;

    await expect(
      selectAuditSnapshot(table, column, 'id-1', 'team-1'),
    ).resolves.toEqual({ name: 'A' });
    expect(query.from).toHaveBeenCalledWith(table);
    expect(eq).toHaveBeenCalledWith(column, 'id-1');
    expect(eq).not.toHaveBeenCalledWith(undefined, 'team-1');
    expect(query.limit).toHaveBeenCalledWith(1);
  });

  test('selectAuditSnapshot keeps a team-owned row to the team', async () => {
    vi.mocked(db.select).mockReturnValue(chain([]) as never);
    const table = { document_id: 'document_id', team_id: 'team_id' };

    await selectAuditSnapshot(
      table as never,
      table.document_id as never,
      'd-1',
      'team-1',
    );
    expect(eq).toHaveBeenCalledWith('team_id', 'team-1');
  });

  test('selectAuditSnapshot reads a team by its key alone', async () => {
    vi.mocked(db.select).mockReturnValue(chain([]) as never);
    const table = { team_id: 'team_id' };

    await selectAuditSnapshot(
      table as never,
      table.team_id as never,
      'team-2',
      'team-1',
    );
    expect(eq).toHaveBeenCalledWith('team_id', 'team-2');
    expect(eq).not.toHaveBeenCalledWith('team_id', 'team-1');
  });
});
