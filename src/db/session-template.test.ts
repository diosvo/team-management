import db from '@/drizzle';
import {
  mockDeleteReturningSuccess,
  mockInsertReturningSuccess,
  mockUpdateReturningSuccess,
} from '@/test/db-operations';
import { MOCK_TEMPLATE } from '@/test/mocks/session-template';
import { MOCK_TEAM } from '@/test/mocks/team';
import {
  MOCK_TRAINING_SESSION,
  MOCK_TRAINING_SESSION_INPUT,
} from '@/test/mocks/training-sessions';

import {
  deleteTemplate,
  insertSessions,
  insertTemplate,
  selectTemplate,
  selectTemplates,
  selectTemplateSessionDates,
  selectUpcomingTemplateSessions,
  updateTemplate,
  updateTemplateWithSessions,
} from './session-template';

vi.mock('@/drizzle', () => ({
  default: {
    query: {
      SessionTemplateTable: { findMany: vi.fn(), findFirst: vi.fn() },
      TrainingSessionTable: { findMany: vi.fn() },
    },
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));

const { SessionTemplateTable, TrainingSessionTable } = db.query;
const ID = MOCK_TEMPLATE.template_id;

describe('session template reads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('lists the templates of a team', async () => {
    vi.mocked(SessionTemplateTable.findMany).mockResolvedValue([MOCK_TEMPLATE]);

    expect(await selectTemplates(MOCK_TEAM.team_id)).toEqual([MOCK_TEMPLATE]);
  });

  test('lists nothing when the read fails', async () => {
    vi.mocked(SessionTemplateTable.findMany).mockRejectedValue(new Error());

    expect(await selectTemplates(MOCK_TEAM.team_id)).toEqual([]);
  });

  test('reads one template of the team', async () => {
    vi.mocked(SessionTemplateTable.findFirst).mockResolvedValue(MOCK_TEMPLATE);

    expect(await selectTemplate(MOCK_TEAM.team_id, ID)).toEqual(MOCK_TEMPLATE);
  });

  test('reads the upcoming open sessions of a template', async () => {
    vi.mocked(TrainingSessionTable.findMany).mockResolvedValue([
      MOCK_TRAINING_SESSION,
    ]);

    expect(await selectUpcomingTemplateSessions(ID, '2026-11-03')).toEqual([
      MOCK_TRAINING_SESSION,
    ]);
  });

  test('reads the dates already generated', async () => {
    vi.mocked(db.select).mockReturnValue({
      from: () => ({
        where: () => Promise.resolve([{ date: '2026-11-09' }]),
      }),
    } as unknown as ReturnType<typeof db.select>);

    expect(await selectTemplateSessionDates(ID, '2026-11-03')).toEqual([
      '2026-11-09',
    ]);
  });
});

describe('session template writes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('inserts a template', async () => {
    mockInsertReturningSuccess([MOCK_TEMPLATE]);

    expect(await insertTemplate(MOCK_TEMPLATE)).toEqual([MOCK_TEMPLATE]);
  });

  test('updates a template', async () => {
    mockUpdateReturningSuccess([MOCK_TEMPLATE]);

    expect(await updateTemplate(ID, { name: 'New' })).toEqual([MOCK_TEMPLATE]);
  });

  test('updates a template and its sessions in one transaction', async () => {
    const template = { name: 'New' };
    const session = { start_time: '18:00' };
    const returning = vi.fn().mockResolvedValue([{ session_id: 's-1' }]);
    const set = vi.fn(() => ({
      where: vi.fn(() => ({ returning })),
    }));
    const tx = { update: vi.fn(() => ({ set })) };
    vi.mocked(db.transaction).mockImplementation((run) => run(tx as never));

    expect(
      await updateTemplateWithSessions(ID, template, session, '2026-11-03'),
    ).toBe(1);
    // One statement each, both on the transaction
    expect(set.mock.calls).toEqual([[template], [session]]);
    expect(db.update).not.toHaveBeenCalled();
  });

  test('deletes a template', async () => {
    mockDeleteReturningSuccess([MOCK_TEMPLATE]);

    expect(await deleteTemplate(ID)).toEqual([MOCK_TEMPLATE]);
  });

  test('inserts generated sessions, if any', async () => {
    mockInsertReturningSuccess([MOCK_TRAINING_SESSION]);

    expect(await insertSessions([])).toEqual([]);
    expect(db.insert).not.toHaveBeenCalled();
    expect(await insertSessions([MOCK_TRAINING_SESSION_INPUT])).toEqual([
      MOCK_TRAINING_SESSION,
    ]);
  });
});
