import { and, asc, eq, gte, inArray } from 'drizzle-orm';

import { SessionStatus } from '@/utils/enum';

import db from '@/drizzle';
import {
  type InsertSessionTemplate,
  type InsertTrainingSession,
  SessionTemplateTable,
  TrainingSessionTable,
} from '@/drizzle/schema';
import type { SessionTemplateWithDetails } from '@/types/training-session';

export async function selectTemplates(
  team_id: string,
): Promise<Array<SessionTemplateWithDetails>> {
  try {
    return await db.query.SessionTemplateTable.findMany({
      where: eq(SessionTemplateTable.team_id, team_id),
      with: { location: { columns: { name: true } } },
      orderBy: [
        asc(SessionTemplateTable.start_time),
        asc(SessionTemplateTable.name),
      ],
    });
  } catch {
    return [];
  }
}

export async function selectTemplate(team_id: string, template_id: string) {
  return db.query.SessionTemplateTable.findFirst({
    where: and(
      eq(SessionTemplateTable.team_id, team_id),
      eq(SessionTemplateTable.template_id, template_id),
    ),
  });
}

export async function insertTemplate(values: InsertSessionTemplate) {
  return db.insert(SessionTemplateTable).values(values).returning();
}

export async function updateTemplate(
  template_id: string,
  values: Partial<InsertSessionTemplate>,
) {
  return db
    .update(SessionTemplateTable)
    .set(values)
    .where(eq(SessionTemplateTable.template_id, template_id))
    .returning();
}

export async function deleteTemplate(template_id: string) {
  return db
    .delete(SessionTemplateTable)
    .where(eq(SessionTemplateTable.template_id, template_id))
    .returning();
}

/** Draft or scheduled sessions of a template from `from` onwards. */
const upcomingSessionsOf = (template_id: string, from: string) =>
  and(
    eq(TrainingSessionTable.template_id, template_id),
    gte(TrainingSessionTable.date, from),
    inArray(TrainingSessionTable.status, [
      SessionStatus.DRAFT,
      SessionStatus.SCHEDULED,
    ]),
  );

/**
 * Updates a template and its upcoming sessions together, or neither.
 * @returns how many sessions changed
 */
export async function updateTemplateWithSessions(
  template_id: string,
  template: Partial<InsertSessionTemplate>,
  session: Partial<InsertTrainingSession>,
  from: string,
) {
  return db.transaction(async (tx) => {
    await tx
      .update(SessionTemplateTable)
      .set(template)
      .where(eq(SessionTemplateTable.template_id, template_id));

    const sessions = await tx
      .update(TrainingSessionTable)
      .set(session)
      .where(upcomingSessionsOf(template_id, from))
      .returning({ session_id: TrainingSessionTable.session_id });

    return sessions.length;
  });
}

/** Upcoming open sessions from a template, which an edit can update. */
export async function selectUpcomingTemplateSessions(
  template_id: string,
  from: string,
) {
  return db.query.TrainingSessionTable.findMany({
    where: upcomingSessionsOf(template_id, from),
    columns: {
      session_id: true,
      date: true,
      start_time: true,
      end_time: true,
      location_id: true,
      type: true,
      min_players: true,
      notes: true,
      status: true,
    },
    orderBy: asc(TrainingSessionTable.date),
  });
}

/** Every date a template already has a session on, from `from` onwards. */
export async function selectTemplateSessionDates(
  template_id: string,
  from: string,
) {
  const rows = await db
    .select({ date: TrainingSessionTable.date })
    .from(TrainingSessionTable)
    .where(
      and(
        eq(TrainingSessionTable.template_id, template_id),
        gte(TrainingSessionTable.date, from),
      ),
    );
  return rows.map(({ date }) => date);
}

export async function insertSessions(values: Array<InsertTrainingSession>) {
  if (values.length === 0) return [];
  return db.insert(TrainingSessionTable).values(values).returning();
}
