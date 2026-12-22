import { isEqual, omit } from 'es-toolkit';

import { toIsoDay } from '@/utils/datetime';
import { type MatchStatus, SessionStatus } from '@/utils/enum';

import { shortTime } from './schedule';

/** A session or match as the group chat message describes it. */
export type ScheduleEvent = {
  date: string;
  start: string;
  end: Nullable<string>;
  venue: Nullable<string>;
  /** Set for a match only. */
  opponent: Nullable<string>;
};

type SavedEvent = ScheduleEvent & { status: string };

export type ScheduleNotice =
  | { kind: 'upcoming'; events: Array<ScheduleEvent> }
  | { kind: 'changed'; before: ScheduleEvent; after: ScheduleEvent }
  | { kind: 'cancelled'; event: ScheduleEvent };

type Venue = { location?: Nullish<{ name: string }> };

export const fromSession = (
  session: { date: string; start_time: string; end_time: string } & Venue,
): ScheduleEvent => ({
  date: session.date,
  start: shortTime(session.start_time),
  end: shortTime(session.end_time),
  venue: session.location?.name ?? null,
  opponent: null,
});

export const fromMatch = (
  match: { date: string; time: string; away_team: { name: string } } & Venue,
): ScheduleEvent => ({
  date: match.date,
  start: shortTime(match.time),
  end: null,
  venue: match.location?.name ?? null,
  opponent: match.away_team.name,
});

// Sessions and matches share these two values
const SCHEDULED: string = SessionStatus.SCHEDULED satisfies MatchStatus;
const CANCELLED: string = SessionStatus.CANCELLED satisfies MatchStatus;

/** Scheduled for today or later: the ones worth telling the team about. */
export const isShareable = ({
  date,
  status,
}: Pick<SavedEvent, 'date' | 'status'>) =>
  status === SCHEDULED && date >= toIsoDay(new Date());

/**
 * What to tell the team after a save; `null` when nothing they see changed.
 * - `before` is `null` for a new session or match.
 * - Drafts and past dates never produce a message.
 */
export function toNotice(
  before: Nullable<SavedEvent>,
  after: SavedEvent,
): Nullable<ScheduleNotice> {
  const announced = before && isShareable(before) ? before : null;

  if (announced && after.status === CANCELLED) {
    return { kind: 'cancelled', event: announced };
  }
  if (!isShareable(after)) return null;
  if (!announced) return { kind: 'upcoming', events: [after] };

  return isEqual(omit(announced, ['status']), omit(after, ['status']))
    ? null
    : { kind: 'changed', before: announced, after };
}
