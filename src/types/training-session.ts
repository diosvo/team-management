import type { Conflict } from '@/lib/schedule';

import type { Attendance, Coach } from '@/drizzle/schema';
import type { Location } from '@/drizzle/schema/location';
import type {
  SessionTemplate,
  TrainingSession,
} from '@/drizzle/schema/training';

/** A session as the database read returns it, before validation. */
export interface TrainingSessionRecord extends TrainingSession {
  location: Nullable<Pick<Location, 'name'>>;
  coach: Nullable<Pick<Coach, 'id'>>;
  attendances: Array<Pick<Attendance, 'attendance_id' | 'status'>>;
  analytics: {
    late: number;
    on_time: number;
    present_rate: number;
  };
}

export interface TrainingSessionWithDetails extends TrainingSessionRecord {
  /** Scheduling checks; empty for completed and cancelled sessions. */
  conflicts: Array<Conflict>;
  /** Free venues to swap in when the session has a venue clash. */
  suggested_venues: Array<Pick<Location, 'location_id' | 'name'>>;
}

export interface TrainingSessionStats {
  completed_sessions: number;
  avg_attendance: number;
  total_hours: number;
}

export interface SessionTemplateWithDetails extends SessionTemplate {
  location: Nullable<Pick<Location, 'name'>>;
}

/** One date a template would generate, as the wizard previews it. */
export interface TemplateOccurrence {
  date: string;
  start_time: string;
  end_time: string;
  /** Half the roster, rounded up, when generated. */
  min_players: Nullable<number>;
  /** A session from this template already exists on that date or week. */
  exists: boolean;
  conflicts: Array<Conflict>;
}
