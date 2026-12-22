'use server';

import { getTranslations } from 'next-intl/server';
import { head } from 'es-toolkit';

import {
  Action,
  AuditVerb,
  Resource,
  SessionStatus,
  type UserRole,
} from '@/utils/enum';
import { can } from '@/utils/permissions';
import { ResponseFactory } from '@/utils/response';

import { audited, recordAudit, toChanges } from '@/lib/audit';
import type { TrainingSearchParams } from '@/lib/nuqs';
import {
  detectConflicts,
  hasBlocking,
  suggestVenues,
  toMinutes,
} from '@/lib/schedule';

import { getDbErrorMessage } from '@/db/pg-error';
import { selectScheduleContext, selectTeamSessionsByIds } from '@/db/schedule';
import {
  deleteSession,
  insertSession,
  selectSessions,
  updateSession,
  updateSessions,
} from '@/db/training-session';
import { selectTeamHeadCoach } from '@/db/user';
import { TrainingSessionTable } from '@/drizzle/schema';
import { localizeIssue } from '@/i18n/zod';
import {
  PatchSessionSchema,
  type PatchSessionSchemaValues,
  UpsertSessionSchema,
  type UpsertSessionSchemaValues,
} from '@/schemas/training';
import type { DateRange } from '@/types/common';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const training = withResource(Resource.TRAINING);

const AUDIT = {
  resource: Resource.TRAINING,
  table: TrainingSessionTable,
  column: TrainingSessionTable.session_id,
};

const dayRange = (date: string): DateRange => ({ from: date, to: date });

export const getCoach = withAuth(
  async ({ team_id }) => await selectTeamHeadCoach(team_id),
);

export const getSessions = withAuth(
  async ({ team_id, role }, filters: TrainingSearchParams) => {
    // Drafts and checks (who is on leave, clashes) are for planning only.
    if (!can(role as UserRole, 'training', 'edit')) {
      const result = await selectSessions(team_id, filters, {
        published: true,
      });

      return {
        ...result,
        data: result.data.map((session) => ({
          ...session,
          override_reason: null,
          conflicts: [],
          suggested_venues: [],
        })),
      };
    }

    const [result, context] = await Promise.all([
      selectSessions(team_id, filters),
      selectScheduleContext(team_id, filters),
    ]);

    return {
      ...result,
      data: result.data.map((session) => {
        const conflicts = detectConflicts(session, context);
        return {
          ...session,
          conflicts,
          suggested_venues: conflicts.some(({ code }) => code === 'venue_clash')
            ? suggestVenues(session, context)
            : [],
        };
      }),
    };
  },
);

export const upsertSession = training(
  ['create', 'edit'],
  async function upsert(
    user,
    session_id: string,
    input: UpsertSessionSchemaValues,
  ) {
    const parsed = UpsertSessionSchema.safeParse(input);
    if (!parsed.success) return await invalidInput();
    const values = parsed.data;

    const t = await getTranslations('actions.training');
    const { team_id } = user;
    try {
      const coach = await selectTeamHeadCoach(team_id);

      if (!coach) {
        return ResponseFactory.error(t('noCoach'));
      }

      await audited(user, { ...AUDIT, id: session_id, values }, () =>
        session_id
          ? updateSession(session_id, values)
          : insertSession({ ...values, team_id, coach_id: coach.id }),
      );

      revalidate.sessions();

      return ResponseFactory.success(t(session_id ? 'updated' : 'created'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

/**
 * Publishes draft sessions as scheduled.
 * - Conflicts require an override reason.
 * - The reason is stored on the session.
 */
export const publishSessions = training(
  ['edit'],
  async function publish(
    user,
    session_ids: Array<string>,
    override_reason?: string,
  ) {
    const t = await getTranslations('actions.training');
    const { team_id } = user;
    try {
      const sessions = (
        await selectTeamSessionsByIds(team_id, session_ids)
      ).filter(({ status }) => status === SessionStatus.DRAFT);

      if (sessions.length === 0) {
        return ResponseFactory.error(t('noDrafts'));
      }

      const dates = sessions.map(({ date }) => date).sort();
      const context = await selectScheduleContext(team_id, {
        from: head(dates)!,
        to: dates.at(-1)!,
      });
      const reason = override_reason?.trim() || null;

      const blocked = sessions.filter((session) =>
        hasBlocking(detectConflicts(session, context)),
      );

      if (blocked.length > 0 && !reason) {
        return ResponseFactory.error(
          t('blockedNeedReason', { count: blocked.length }),
        );
      }

      const blockedIds = new Set(blocked.map(({ session_id }) => session_id));
      const clean = sessions
        .map(({ session_id }) => session_id)
        .filter((id) => !blockedIds.has(id));

      await Promise.all([
        updateSessions(clean, {
          status: SessionStatus.SCHEDULED,
          override_reason: null,
        }),
        updateSessions([...blockedIds], {
          status: SessionStatus.SCHEDULED,
          override_reason: reason,
        }),
      ]);

      await recordAudit(user, {
        resource: Resource.TRAINING,
        action: AuditVerb.PUBLISH,
        reason: blocked.length > 0 ? reason : null,
        changes: toChanges(null, {
          published: clean,
          published_with_conflicts: [...blockedIds],
        }),
      });

      revalidate.sessions();

      return ResponseFactory.success(
        t('published', { count: sessions.length }),
      );
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

/** Moves, re-venues or cancels inline; reports what stays unresolved. */
export const updateSessionDetails = training(
  ['edit'],
  async function patch(
    user,
    session_id: string,
    changes: PatchSessionSchemaValues,
  ) {
    const { team_id } = user;
    const [t, tValidation] = await Promise.all([
      getTranslations('actions.training'),
      getTranslations('validation'),
    ]);
    const parsed = PatchSessionSchema.safeParse(changes, {
      error: (issue) => localizeIssue(issue, tValidation),
    });
    if (!parsed.success) {
      // Schema-specific messages are `validation` keys
      const message = head(parsed.error.issues)!.message;
      return ResponseFactory.error(
        tValidation.has(message as never)
          ? tValidation(message as never)
          : message,
      );
    }

    try {
      const [session] = await selectTeamSessionsByIds(team_id, [session_id]);
      if (!session) return ResponseFactory.error(t('notFound'));

      const next = { ...session, ...parsed.data };
      if (toMinutes(next.end_time) <= toMinutes(next.start_time)) {
        return ResponseFactory.error(tValidation('endTimeAfterStartTime'));
      }

      const [updated] = await updateSession(session_id, parsed.data);
      await recordAudit(user, {
        resource: Resource.TRAINING,
        action: Action.EDIT,
        target_id: session_id,
        changes: toChanges(session, parsed.data),
      });

      revalidate.sessions();

      const context = await selectScheduleContext(team_id, dayRange(next.date));
      const blocking = detectConflicts(updated ?? next, context).filter(
        ({ severity }) => severity === 'blocking',
      ).length;

      return ResponseFactory.success(
        blocking > 0
          ? t('detailsUpdatedBlocking', { count: blocking })
          : t('detailsUpdated'),
      );
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const removeSession = training(
  ['delete'],
  async function remove(user, session_id: string) {
    const t = await getTranslations('actions.training');
    try {
      await audited(user, { ...AUDIT, id: session_id }, () =>
        deleteSession(session_id),
      );

      revalidate.sessions();

      return ResponseFactory.success(t('deleted'));
    } catch (error) {
      const shortId = session_id.slice(0, 8);
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(`${message} (id: ${shortId})`);
    }
  },
);
