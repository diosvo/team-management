import { AttendanceStatus, SessionStatus, SessionType } from '@/utils/enum';

import type { InsertTrainingSession, TrainingSession } from '@/drizzle/schema';
import type { TrainingSessionWithDetails } from '@/types/training-session';

import { MOCK_LOCATION } from './location';
import { MOCK_TEAM } from './team';
import { MOCK_COACH } from './user';

export const MOCK_TRAINING_SESSION_INPUT: InsertTrainingSession = {
  team_id: MOCK_TEAM.team_id,
  coach_id: MOCK_COACH.id,
  location_id: MOCK_LOCATION.location_id,
  type: SessionType.TRAINING,
  date: '2026-12-12',
  start_time: '09:00:00',
  end_time: '11:00:00',
  status: SessionStatus.COMPLETED,
};

export const MOCK_TRAINING_SESSION: TrainingSession = {
  ...(MOCK_TRAINING_SESSION_INPUT as TrainingSession),
  session_id: 'session-123',
  template_id: null,
  min_players: null,
  notes: null,
  override_reason: null,
  created_at: new Date('2026-01-01'),
  updated_at: new Date('2026-01-01'),
};

// Sessions with relationships (for db layer with 'with' queries)
const createSessionWithDetails = (
  id: string,
  status: SessionStatus,
  startTime: string,
  endTime: string,
  attendances: Array<{ attendance_id: string; status: AttendanceStatus }>,
) => ({
  ...MOCK_TRAINING_SESSION,
  session_id: id,
  status,
  start_time: startTime,
  end_time: endTime,
  location: { name: MOCK_LOCATION.name },
  coach: { id: MOCK_COACH.id },
  attendances,
});

const COMPLETED_SESSION_ROW = createSessionWithDetails(
  'session-1',
  SessionStatus.COMPLETED,
  '09:00:00',
  '11:00:00',
  [
    { attendance_id: 'att-1', status: AttendanceStatus.ON_TIME },
    { attendance_id: 'att-2', status: AttendanceStatus.LATE },
    { attendance_id: 'att-3', status: AttendanceStatus.ABSENT },
  ],
);

const SCHEDULED_SESSION_ROW = createSessionWithDetails(
  'session-2',
  SessionStatus.SCHEDULED,
  '10:00:00',
  '12:00:00',
  [
    { attendance_id: 'att-4', status: AttendanceStatus.ON_TIME },
    { attendance_id: 'att-5', status: AttendanceStatus.ON_TIME },
  ],
);

export const MOCK_SESSIONS_DB_RESULT = [
  COMPLETED_SESSION_ROW,
  SCHEDULED_SESSION_ROW,
];

export const MOCK_TRAINING_SESSION_RESPONSE = {
  data: [
    {
      ...COMPLETED_SESSION_ROW,
      attendance_count: 3,
      analytics: {
        late: 1,
        on_time: 1,
        present_rate: 66.7,
      },
    },
    {
      ...SCHEDULED_SESSION_ROW,
      attendance_count: 2,
      analytics: {
        late: 0,
        on_time: 2,
        present_rate: 100,
      },
    },
  ],
  stats: {
    completed_sessions: 1,
    avg_attendance: 2.5,
    total_hours: 4,
  },
};

/** A validated draft as the training page receives it. */
export const MOCK_DRAFT_SESSION: TrainingSessionWithDetails = {
  ...(MOCK_TRAINING_SESSION_RESPONSE.data[1] as Omit<
    TrainingSessionWithDetails,
    'conflicts' | 'suggested_venues'
  >),
  session_id: 'draft-1',
  date: '2026-11-04',
  status: SessionStatus.DRAFT,
  conflicts: [
    {
      code: 'unpublished',
      severity: 'info',
    },
  ],
  suggested_venues: [],
};

/** A draft with a venue clash and a free venue to swap in. */
export const MOCK_BLOCKED_SESSION: TrainingSessionWithDetails = {
  ...MOCK_DRAFT_SESSION,
  session_id: 'draft-2',
  date: '2026-11-05',
  conflicts: [
    {
      code: 'venue_clash',
      severity: 'blocking',
      values: { kind: 'session', team: 'U18', time: '10:00-12:00' },
    },
    ...MOCK_DRAFT_SESSION.conflicts,
  ],
  suggested_venues: [
    { location_id: 'b3e1f0c2-7d4a-4e5b-9c6d-1a2b3c4d5e6f', name: 'Court B' },
  ],
};
