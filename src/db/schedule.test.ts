import { EMPTY_SCHEDULE_CONTEXT } from '@/lib/schedule';

import db from '@/drizzle';
import { MOCK_DATE_RANGE } from '@/test/mocks/analytics';
import { MOCK_TEAM } from '@/test/mocks/team';
import { MOCK_TRAINING_SESSION } from '@/test/mocks/training-sessions';

import { selectScheduleContext, selectTeamSessionsByIds } from './schedule';

vi.mock('@/drizzle', () => ({
  default: {
    query: { TrainingSessionTable: { findMany: vi.fn() } },
    select: vi.fn(),
  },
}));

const findMany = vi.mocked(db.query.TrainingSessionTable.findMany);

/** Every chained call returns the builder; awaiting it gives `rows`. */
function chain(rows: Array<unknown>) {
  const builder: Record<string, unknown> = {
    then: (resolve: (rows: Array<unknown>) => void) => resolve(rows),
  };
  for (const method of ['from', 'where', 'innerJoin', 'orderBy']) {
    builder[method] = () => builder;
  }
  return builder as unknown as ReturnType<typeof db.select>;
}

describe('selectScheduleContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('loads the calendar, grouping leave requests by day', async () => {
    const match = { match_id: 'm-1' };
    const location = { location_id: 'l-1', name: 'Court A' };
    findMany.mockResolvedValue([MOCK_TRAINING_SESSION]);
    vi.mocked(db.select)
      .mockReturnValueOnce(chain([match]))
      .mockReturnValueOnce(
        chain([
          { player_id: 'p1', date: '2026-11-09', name: 'An' },
          { player_id: 'p2', date: '2026-11-09', name: 'Binh' },
          { player_id: 'p1', date: '2026-11-10', name: 'An' },
        ]),
      )
      .mockReturnValueOnce(chain([{ id: 'p1' }, { id: 'p2' }]))
      .mockReturnValueOnce(chain([location]));

    expect(
      await selectScheduleContext(MOCK_TEAM.team_id, MOCK_DATE_RANGE),
    ).toEqual({
      sessions: [MOCK_TRAINING_SESSION],
      matches: [match],
      leaves: {
        '2026-11-09': [
          { player_id: 'p1', name: 'An' },
          { player_id: 'p2', name: 'Binh' },
        ],
        '2026-11-10': [{ player_id: 'p1', name: 'An' }],
      },
      roster_size: 2,
      locations: [location],
    });
  });

  test('falls back to an empty calendar', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    findMany.mockRejectedValue(new Error('boom'));
    vi.mocked(db.select).mockImplementation(() => chain([]));

    expect(
      await selectScheduleContext(MOCK_TEAM.team_id, MOCK_DATE_RANGE),
    ).toEqual(EMPTY_SCHEDULE_CONTEXT);
    error.mockRestore();
  });
});

describe('selectTeamSessionsByIds', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('skips the query without ids', async () => {
    expect(await selectTeamSessionsByIds(MOCK_TEAM.team_id, [])).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  test('reads the sessions of the team', async () => {
    findMany.mockResolvedValue([MOCK_TRAINING_SESSION]);

    expect(
      await selectTeamSessionsByIds(MOCK_TEAM.team_id, [
        MOCK_TRAINING_SESSION.session_id,
      ]),
    ).toEqual([MOCK_TRAINING_SESSION]);
  });
});
