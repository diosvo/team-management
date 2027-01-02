import type { AttendanceStatus, enumUnion } from '@/utils/enum';

import type { Attendance } from '@/drizzle/schema/attendance';
import type { User } from '@/drizzle/schema/user';

export type AttendanceStatusValues = enumUnion<typeof AttendanceStatus>;

export interface AttendanceWithPlayer extends Attendance {
  player: {
    user: Pick<User, 'name'>;
  };
}

export interface AttendanceStats {
  absent_count: number;
  present_rate: number;
}
