import { and, asc, eq, inArray, isNull, ne } from 'drizzle-orm';

import { MatchStatus, SessionStatus, UserRole, UserState } from '@/utils/enum';

import { EMPTY_SCHEDULE_CONTEXT, type ScheduleContext } from '@/lib/schedule';

import db from '@/drizzle';
import {
  AttendanceTable,
  LocationTable,
  MatchTable,
  TrainingSessionTable,
  UserTable,
} from '@/drizzle/schema';
import type { DateRange } from '@/types/common';

import { withinRange } from './utils';

/**
 * Loads the schedule context:
 * - All sessions and matches in the range (across teams, for clash detection)
 * - Team leave requests and active player count
 * - Available locations
 *
 * Falls back to an empty context if loading fails.
 */
export async function selectScheduleContext(
  team_id: string,
  range: DateRange,
): Promise<ScheduleContext> {
  try {
    return await loadScheduleContext(team_id, range);
  } catch (error) {
    console.error('Error loading schedule context:', error);
    return EMPTY_SCHEDULE_CONTEXT;
  }
}

async function loadScheduleContext(
  team_id: string,
  range: DateRange,
): Promise<ScheduleContext> {
  const [sessions, matches, leaves, players, locations] = await Promise.all([
    db.query.TrainingSessionTable.findMany({
      where: and(
        withinRange(TrainingSessionTable.date, range),
        ne(TrainingSessionTable.status, SessionStatus.CANCELLED),
      ),
      columns: {
        session_id: true,
        team_id: true,
        coach_id: true,
        location_id: true,
        type: true,
        date: true,
        start_time: true,
        end_time: true,
        status: true,
        min_players: true,
      },
      with: { team: { columns: { name: true } } },
    }),
    db
      .select({
        match_id: MatchTable.match_id,
        date: MatchTable.date,
        time: MatchTable.time,
        location_id: MatchTable.location_id,
        home_team: MatchTable.home_team,
        away_team: MatchTable.away_team,
        status: MatchTable.status,
      })
      .from(MatchTable)
      .where(
        and(
          withinRange(MatchTable.date, range),
          ne(MatchTable.status, MatchStatus.CANCELLED),
        ),
      ),
    // Session-less attendance rows are leave requests.
    db
      .select({
        player_id: AttendanceTable.player_id,
        date: AttendanceTable.date,
        name: UserTable.name,
      })
      .from(AttendanceTable)
      .innerJoin(UserTable, eq(UserTable.id, AttendanceTable.player_id))
      .where(
        and(
          eq(UserTable.team_id, team_id),
          isNull(AttendanceTable.session_id),
          withinRange(AttendanceTable.date, range),
        ),
      ),
    db
      .select({ id: UserTable.id })
      .from(UserTable)
      .where(
        and(
          eq(UserTable.team_id, team_id),
          eq(UserTable.role, UserRole.PLAYER),
          eq(UserTable.state, UserState.ACTIVE),
        ),
      ),
    db
      .select({
        location_id: LocationTable.location_id,
        name: LocationTable.name,
      })
      .from(LocationTable)
      .orderBy(asc(LocationTable.name)),
  ]);

  const leavesByDay: ScheduleContext['leaves'] = {};
  for (const { date, player_id, name } of leaves) {
    (leavesByDay[date] ??= []).push({ player_id, name });
  }

  return {
    sessions,
    matches,
    leaves: leavesByDay,
    roster_size: players.length,
    locations,
  };
}

/** Sessions of a team by id, for actions that act on a selection. */
export async function selectTeamSessionsByIds(
  team_id: string,
  session_ids: Array<string>,
) {
  if (session_ids.length === 0) return [];

  return db.query.TrainingSessionTable.findMany({
    where: and(
      eq(TrainingSessionTable.team_id, team_id),
      inArray(TrainingSessionTable.session_id, session_ids),
    ),
  });
}
