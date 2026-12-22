import { desc, eq } from 'drizzle-orm';

import { AttendanceStatus } from '@/utils/enum';

import db from '@/drizzle';
import {
  AttendanceTable,
  type InsertAttendance,
} from '@/drizzle/schema/attendance';
import { UserTable } from '@/drizzle/schema/user';
import {
  mockDeleteFailure,
  mockDeleteSuccess,
  mockInsertReturningFailure,
  mockInsertReturningSuccess,
  mockSelectFailure,
  mockSelectSuccess,
  mockUpdateFailure,
  mockUpdateSuccess,
} from '@/test/db-operations';
import {
  MOCK_ATTENDANCE_BY_DATE,
  MOCK_ATTENDANCE_INPUT,
  MOCK_ATTENDANCE_ON_TIME,
  MOCK_ATTENDANCE_RESPONSE,
} from '@/test/mocks/attendance';
import { MOCK_TEAM } from '@/test/mocks/team';

import {
  deleteAttendance,
  insertAttendance,
  selectAttendances,
  updateAttendance,
} from './attendance';
import { teamAttendanceIn } from './attendance-utils';

vi.mock('@/drizzle', () => ({
  default: {
    select: vi.fn(),
    insert: vi.fn(() => ({
      values: vi.fn(),
    })),
    update: vi.fn(() => ({
      set: vi.fn(() => ({
        where: vi.fn(),
      })),
    })),
    delete: vi.fn(() => ({
      where: vi.fn(),
    })),
  },
}));

vi.mock('@/drizzle/schema/attendance', () => ({
  AttendanceTable: {
    attendance_id: 'attendance_id',
    player_id: 'player_id',
    date: 'date',
    status: 'status',
  },
}));

vi.mock('@/drizzle/schema/user', () => ({
  UserTable: {
    id: 'id',
    name: 'name',
    team_id: 'team_id',
  },
}));

vi.mock('./attendance-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./attendance-utils')>()),
  teamAttendanceIn: vi.fn((team_id, range) => ({ team_id, range })),
}));

const MOCK_ATTENDANCE_ID = MOCK_ATTENDANCE_ON_TIME.attendance_id;

// Joined rows, before folding into `player.user.name`
const MOCK_JOINED_ROWS = MOCK_ATTENDANCE_BY_DATE.map(
  ({ player, ...attendance }) => ({ attendance, name: player.user.name }),
);

describe('selectAttendances', () => {
  const RANGE = { from: '2026-02-01', to: '2026-02-28' };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('returns attendance records with stats when database query succeeds', async () => {
    const { mockFrom, mockInnerJoin, mockWhereWithGroupBy, mockOrderBy } =
      mockSelectSuccess(MOCK_JOINED_ROWS);

    const result = await selectAttendances(MOCK_TEAM.team_id, RANGE);

    expect(result).toEqual(MOCK_ATTENDANCE_RESPONSE);
    // Verify query construction
    expect(db.select).toHaveBeenCalledWith({
      attendance: AttendanceTable,
      name: UserTable.name,
    });
    expect(mockFrom).toHaveBeenCalledWith(AttendanceTable);
    // The player supplies the name; the team is the one on the date
    expect(mockInnerJoin).toHaveBeenCalledWith(
      UserTable,
      eq(UserTable.id, AttendanceTable.player_id),
    );
    expect(mockWhereWithGroupBy).toHaveBeenCalledWith(
      teamAttendanceIn(MOCK_TEAM.team_id, RANGE),
    );
    // Newest day first, then by status within the day
    expect(mockOrderBy).toHaveBeenCalledWith(
      desc(AttendanceTable.date),
      desc(AttendanceTable.status),
    );
  });

  test('lists upcoming leave without lowering the present rate', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-02-10T12:00:00'));
    const [today] = MOCK_JOINED_ROWS;
    const leave = {
      ...today!,
      attendance: {
        ...today!.attendance,
        session_id: null,
        date: '2026-02-20',
        status: AttendanceStatus.ABSENT,
      },
    };
    mockSelectSuccess([leave, today]);

    const result = await selectAttendances(MOCK_TEAM.team_id, RANGE);
    vi.useRealTimers();

    expect(result.data).toHaveLength(2);
    expect(result.stats).toMatchObject({ absent_count: 1, present_rate: 100 });
  });

  test('returns a zero present rate when there are no records', async () => {
    mockSelectSuccess([]);

    const result = await selectAttendances(MOCK_TEAM.team_id, RANGE);

    expect(result).toEqual({
      stats: {
        on_time_count: 0,
        late_count: 0,
        absent_count: 0,
        present_rate: 0,
      },
      data: [],
    });
  });

  test.each([
    {
      description: 'fails',
      mockError: new Error('Database error'),
    },
    {
      description: 'throws non-error exceptions',
      mockError: 'Unknown error',
    },
  ])(
    'returns default stats when database query $description',
    async ({ mockError }) => {
      mockSelectFailure(mockError as string | Error);

      const result = await selectAttendances(MOCK_TEAM.team_id, RANGE);

      expect(result).toEqual({
        stats: {
          on_time_count: 0,
          late_count: 0,
          absent_count: 0,
          present_rate: 0,
        },
        data: [],
      });
    },
  );
});

describe('insertAttendance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockInsertData: InsertAttendance = MOCK_ATTENDANCE_INPUT;

  test('inserts attendance successfully', async () => {
    const { mockValues } = mockInsertReturningSuccess({
      attendance_id: MOCK_ATTENDANCE_ON_TIME.attendance_id,
    });

    const result = await insertAttendance(mockInsertData);

    expect(result).toEqual({
      attendance_id: MOCK_ATTENDANCE_ON_TIME.attendance_id,
    });

    // Verify query construction
    expect(db.insert).toHaveBeenCalledWith(AttendanceTable);
    expect(mockValues).toHaveBeenCalledWith(mockInsertData);
  });

  test('throws error when insert fails', async () => {
    const message = 'Insert failed';
    mockInsertReturningFailure(message);

    await expect(insertAttendance(mockInsertData)).rejects.toThrow(message);
  });
});

describe('updateAttendance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const updatedAttendance: Partial<InsertAttendance> = {
    status: MOCK_ATTENDANCE_INPUT.status,
    reason: 'Updated reason',
  };

  test('updates attendance successfully', async () => {
    const { mockWhere, mockSet } = mockUpdateSuccess({
      attendance_id: MOCK_ATTENDANCE_ID,
    });

    const result = await updateAttendance(
      MOCK_ATTENDANCE_ID,
      updatedAttendance,
    );

    expect(result).toEqual({
      attendance_id: MOCK_ATTENDANCE_ID,
    });

    // Verify query construction
    expect(db.update).toHaveBeenCalledWith(AttendanceTable);
    expect(mockSet).toHaveBeenCalledWith(updatedAttendance);
    expect(eq).toHaveBeenCalledWith(
      AttendanceTable.attendance_id,
      MOCK_ATTENDANCE_ID,
    );
    expect(mockWhere).toHaveBeenCalledWith({
      field: AttendanceTable.attendance_id,
      value: MOCK_ATTENDANCE_ID,
      type: 'eq',
    });
  });

  test('throws error when update fails', async () => {
    const message = 'Update failed';
    mockUpdateFailure(message);

    await expect(
      updateAttendance(MOCK_ATTENDANCE_ID, updatedAttendance),
    ).rejects.toThrow(message);
  });
});

describe('deleteAttendance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('deletes attendance successfully', async () => {
    const mockWhere = mockDeleteSuccess({
      attendance_id: MOCK_ATTENDANCE_ID,
    });

    const result = await deleteAttendance(MOCK_ATTENDANCE_ID);

    expect(result).toEqual({
      attendance_id: MOCK_ATTENDANCE_ID,
    });

    // Verify query construction
    expect(db.delete).toHaveBeenCalledWith(AttendanceTable);
    expect(eq).toHaveBeenCalledWith(
      AttendanceTable.attendance_id,
      MOCK_ATTENDANCE_ID,
    );
    expect(mockWhere).toHaveBeenCalledWith({
      field: AttendanceTable.attendance_id,
      value: MOCK_ATTENDANCE_ID,
      type: 'eq',
    });
  });

  test('throws error when delete fails', async () => {
    const message = 'Delete failed';
    mockDeleteFailure(message);

    await expect(deleteAttendance(MOCK_ATTENDANCE_ID)).rejects.toThrow(message);
  });
});
