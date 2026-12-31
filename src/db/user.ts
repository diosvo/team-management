import { and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';

import { UserRole, UserState } from '@/utils/enum';

import db from '@/drizzle';
import {
  type Coach,
  CoachTable,
  type InsertCoach,
} from '@/drizzle/schema/coach';
import {
  type InsertPlayer,
  type Player,
  PlayerTable,
} from '@/drizzle/schema/player';
import { type InsertUser, type User, UserTable } from '@/drizzle/schema/user';
import { type UserTeam, UserTeamTable } from '@/drizzle/schema/user-team';

/** Full user reads leave out the account-lockout state (auth-internal). */
const WITHOUT_LOCKOUT = {
  failed_login_attempts: false,
  locked_until: false,
} as const;

/** The roster table's subset of the user row, without PII. */
export type RosterUser = Pick<
  User,
  'id' | 'name' | 'email' | 'state' | 'role' | 'emailVerified'
> &
  Partial<{
    player: Nullish<
      Pick<
        Player,
        | 'jersey_number'
        | 'jersey_name'
        | 'shirt_size'
        | 'short_size'
        | 'short_form'
        | 'position'
      >
    >;
    coach: Nullish<Pick<Coach, 'position'>>;
  }>;

/** The user's jersey number, for `orderBy`; `null` if none. */
const jerseyNumber = sql`(select p.jersey_number from ${PlayerTable} p where p.id = ${UserTable.id})`;

/** Active members first, then by jersey number. */
export async function selectRosterUsers(
  team_id: string,
): Promise<Array<RosterUser>> {
  try {
    return await db.query.UserTable.findMany({
      columns: {
        id: true,
        name: true,
        email: true,
        state: true,
        role: true,
        emailVerified: true,
      },
      where: and(
        eq(UserTable.team_id, team_id),
        ne(UserTable.role, UserRole.SUPER_ADMIN),
      ),
      with: {
        player: {
          columns: {
            jersey_number: true,
            jersey_name: true,
            shirt_size: true,
            short_size: true,
            short_form: true,
            position: true,
          },
        },
        coach: {
          columns: {
            position: true,
          },
        },
      },
      orderBy: [
        desc(eq(UserTable.state, UserState.ACTIVE)),
        asc(jerseyNumber),
        asc(UserTable.name),
      ],
    });
  } catch {
    return [];
  }
}

export async function selectUsers(team_id: string): Promise<Array<User>> {
  try {
    return await db.query.UserTable.findMany({
      columns: WITHOUT_LOCKOUT,
      where: and(
        eq(UserTable.team_id, team_id),
        ne(UserTable.role, UserRole.SUPER_ADMIN),
      ),
      with: {
        player: true,
        coach: true,
      },
    });
  } catch {
    return [];
  }
}

/** What the player pickers need, without PII; Registration fetches PII server-side. */
export type PlayerOption = Pick<User, 'id' | 'name' | 'image'> & {
  player?: Nullish<Player>;
};

const activePlayersOf = (team_id: string) =>
  and(
    eq(UserTable.team_id, team_id),
    eq(UserTable.role, UserRole.PLAYER),
    eq(UserTable.state, UserState.ACTIVE),
  );

export async function selectActivePlayers(
  team_id: string,
): Promise<Array<PlayerOption>> {
  try {
    return await db.query.UserTable.findMany({
      columns: { id: true, name: true, image: true },
      where: activePlayersOf(team_id),
      with: {
        player: true,
      },
    });
  } catch {
    return [];
  }
}

/** Full rows (with PII) of a team's given active players, for the registration export. */
export async function selectRegistrationPlayers(
  team_id: string,
  ids: Array<string>,
): Promise<Array<User>> {
  if (ids.length === 0) return [];
  try {
    return await db.query.UserTable.findMany({
      columns: WITHOUT_LOCKOUT,
      where: and(activePlayersOf(team_id), inArray(UserTable.id, ids)),
      with: {
        player: true,
      },
    });
  } catch {
    return [];
  }
}

export async function selectTeamHeadCoach(team_id: string) {
  try {
    const coach = await db
      .select({
        id: UserTable.id,
        name: UserTable.name,
      })
      .from(UserTable)
      .leftJoin(CoachTable, eq(CoachTable.id, UserTable.id))
      .where(
        and(eq(UserTable.team_id, team_id), eq(UserTable.role, UserRole.COACH)),
      );

    return coach.length > 0 ? coach[0] : null;
  } catch {
    return null;
  }
}

export async function selectUserById(id: string): Promise<Nullish<User>> {
  try {
    const user = await db.query.UserTable.findFirst({
      columns: WITHOUT_LOCKOUT,
      where: eq(UserTable.id, id),
      with: {
        coach: true,
        player: true,
        // The open stint's dates; past stints come from `getMemberships`
        memberships: {
          where: isNull(UserTeamTable.leave_date),
          limit: 1,
        },
      },
    });

    if (!user) return null;

    const { memberships, ...rest } = user;
    const [current] = memberships;

    return {
      ...rest,
      join_date: current?.join_date ?? null,
      leave_date: current?.leave_date ?? null,
    };
  } catch {
    return null;
  }
}

export async function updateUser(user_id: string, user: Partial<InsertUser>) {
  return await db.update(UserTable).set(user).where(eq(UserTable.id, user_id));
}

/** Updates a user, their open stint and role rows in one transaction. */
export async function updateUserTeamInfo(
  user_id: string,
  values: {
    user: Partial<InsertUser>;
    remove: { player: boolean; coach: boolean };
  } & Partial<{
    membership: Partial<Pick<UserTeam, 'join_date' | 'leave_date'>>;
    /** Opens a new stint for a returning member (no stint is open). */
    rejoin: Pick<UserTeam, 'team_id' | 'join_date'>;
    player: Omit<InsertPlayer, 'id'>;
    coach: Omit<InsertCoach, 'id'>;
  }>,
) {
  const { user, membership, rejoin, player, coach, remove } = values;

  return await db.transaction(async (tx) => {
    if (player) {
      const row = { id: user_id, ...player };
      await tx
        .insert(PlayerTable)
        .values(row)
        .onConflictDoUpdate({ target: PlayerTable.id, set: row });
    }

    if (coach) {
      const row = { id: user_id, ...coach };
      await tx
        .insert(CoachTable)
        .values(row)
        .onConflictDoUpdate({ target: CoachTable.id, set: row });
    }

    await tx.update(UserTable).set(user).where(eq(UserTable.id, user_id));

    // `join_date` belongs to the open stint, not the user row
    if (membership) {
      await tx
        .update(UserTeamTable)
        .set(membership)
        .where(
          and(
            eq(UserTeamTable.user_id, user_id),
            isNull(UserTeamTable.leave_date),
          ),
        );
    }

    if (rejoin) {
      await tx.insert(UserTeamTable).values({ user_id, ...rejoin });
    }

    if (remove.player) {
      await tx.delete(PlayerTable).where(eq(PlayerTable.id, user_id));
    }

    if (remove.coach) {
      await tx.delete(CoachTable).where(eq(CoachTable.id, user_id));
    }
  });
}

export async function deleteUser(user_id: string) {
  return await db.delete(UserTable).where(eq(UserTable.id, user_id));
}
