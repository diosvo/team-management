'use server';

import { getTranslations } from 'next-intl/server';
import { countBy, head } from 'es-toolkit';

import { toIsoDay } from '@/utils/datetime';
import {
  AuditSubject,
  AuditVerb,
  RepeatUnit,
  Resource,
  SessionStatus,
} from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited, recordAudit, toChanges } from '@/lib/audit';
import {
  type Conflict,
  detectConflicts,
  halfSquad,
  hasBlocking,
  MAX_GENERATE_WEEKS,
  templateDates,
  weekOf,
} from '@/lib/schedule';

import { getDbErrorMessage } from '@/db/pg-error';
import { selectScheduleContext } from '@/db/schedule';
import {
  deleteTemplate,
  insertSessions,
  insertTemplate,
  selectTemplate,
  selectTemplates,
  selectTemplateSessionDates,
  selectUpcomingTemplateSessions,
  updateTemplate,
} from '@/db/session-template';
import { updateSession } from '@/db/training-session';
import { selectTeamHeadCoach } from '@/db/user';
import type { SessionTemplate } from '@/drizzle/schema';
import { SessionTemplateTable } from '@/drizzle/schema';
import { localizeIssue } from '@/i18n/zod';
import {
  UpsertTemplateSchema,
  type UpsertTemplateSchemaValues,
} from '@/schemas/training';
import type { TemplateOccurrence } from '@/types/training-session';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';

const training = withResource(Resource.TRAINING);

const AUDIT = {
  resource: AuditSubject.SESSION_TEMPLATE,
  table: SessionTemplateTable,
  column: SessionTemplateTable.template_id,
};

const DUPLICATE: Conflict = {
  code: 'duplicate',
  severity: 'info',
};

const today = () => toIsoDay(new Date());

const clampWeeks = (weeks: number) =>
  Math.min(Math.max(Math.trunc(weeks) || 1, 1), MAX_GENERATE_WEEKS);

/**
 * Plans template occurrences over the next `weeks` weeks.
 * - Validates dates against the calendar.
 * - Shared by preview and generation for consistent results.
 */
async function planOccurrences(
  team_id: string,
  template: SessionTemplate,
  weeks: number,
): Promise<Array<TemplateOccurrence>> {
  const dates = templateDates(template, clampWeeks(weeks));
  if (dates.length === 0) return [];

  const [existing, context, coach] = await Promise.all([
    selectTemplateSessionDates(template.template_id, weekOf(head(dates)!)),
    selectScheduleContext(team_id, { from: head(dates)!, to: dates.at(-1)! }),
    selectTeamHeadCoach(team_id),
  ]);
  const generated = new Set(existing);
  // A session moved to another day keeps its week covered, so a week counts
  // as generated once it holds a session per picked weekday.
  const perWeek = countBy(existing, weekOf);
  const isGenerated = (date: string) =>
    generated.has(date) ||
    (template.repeat_unit === RepeatUnit.WEEK &&
      (perWeek[weekOf(date)] ?? 0) >= template.days_of_week.length);

  const min_players = halfSquad(context.roster_size);

  return dates.map((date) => {
    const occurrence = {
      date,
      start_time: template.start_time,
      end_time: template.end_time,
      min_players,
    };

    if (isGenerated(date)) {
      return { ...occurrence, exists: true, conflicts: [DUPLICATE] };
    }

    // Every generated session is a draft; saying so on each row is noise.
    const conflicts = detectConflicts(
      {
        ...occurrence,
        team_id,
        coach_id: coach?.id ?? null,
        location_id: template.location_id,
        status: SessionStatus.DRAFT,
      },
      context,
    ).filter(({ code }) => code !== 'unpublished');

    return { ...occurrence, exists: false, conflicts };
  });
}

export const getTemplates = withAuth(
  async ({ team_id }) => await selectTemplates(team_id),
);

/** "What changed?": the upcoming sessions a template edit would touch. */
export const getTemplateImpact = withAuth(
  async ({ team_id }, template_id: string) => {
    if (!(await selectTemplate(team_id, template_id))) return [];
    return await selectUpcomingTemplateSessions(template_id, today());
  },
);

export const upsertTemplate = training(
  ['create', 'edit'],
  async function upsert(
    user,
    template_id: string,
    values: UpsertTemplateSchemaValues,
    { applyToUpcoming = false }: { applyToUpcoming?: boolean } = {},
  ) {
    const [t, tValidation] = await Promise.all([
      getTranslations('actions.sessionTemplate'),
      getTranslations('validation'),
    ]);
    const parsed = UpsertTemplateSchema.safeParse(values, {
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
    const data = parsed.data;
    const { team_id } = user;

    try {
      if (!template_id) {
        await audited(user, { ...AUDIT, id: null, values: data }, () =>
          insertTemplate({ ...data, team_id }),
        );
        revalidate.templates();
        return ResponseFactory.success(t('created'));
      }

      if (!(await selectTemplate(team_id, template_id))) {
        return ResponseFactory.error(t('notFound'));
      }

      await audited(user, { ...AUDIT, id: template_id, values: data }, () =>
        updateTemplate(template_id, data),
      );

      let applied = 0;
      if (applyToUpcoming) {
        const upcoming = await selectUpcomingTemplateSessions(
          template_id,
          today(),
        );

        // Dates stay put: a new rhythm applies to sessions generated next.
        for (const session of upcoming) {
          await updateSession(session.session_id, {
            type: data.type,
            start_time: data.start_time,
            end_time: data.end_time,
            location_id: data.location_id ?? null,
          });
          applied++;
        }
      }

      revalidate.templates();
      if (applied > 0) revalidate.sessions();

      return ResponseFactory.success(
        applied > 0
          ? t('updatedWithSessions', { count: applied })
          : t('updated'),
      );
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const removeTemplate = training(
  ['delete'],
  async function remove(user, template_id: string) {
    const t = await getTranslations('actions.sessionTemplate');
    try {
      await audited(user, { ...AUDIT, id: template_id }, () =>
        deleteTemplate(template_id),
      );

      revalidate.templates();

      return ResponseFactory.success(t('deleted'));
    } catch (error) {
      const shortId = template_id.slice(0, 8);
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(`${message} (id: ${shortId})`);
    }
  },
);

export const getTemplatePreview = training(
  ['create'],
  async function preview({ team_id }, template_id: string, weeks: number) {
    const template = await selectTemplate(team_id, template_id);
    if (!template) return [];
    return planOccurrences(team_id, template, weeks);
  },
  false, // reads only
);

/**
 * "Create next N weeks": inserts the previewed dates as drafts linked to the
 * template. Dates that already have a session from it are skipped, so
 * running it again only fills the gaps.
 */
export const createSessionsFromTemplate = training(
  ['create'],
  async function generate(user, template_id: string, weeks: number) {
    const { team_id } = user;
    const [t, tTraining] = await Promise.all([
      getTranslations('actions.sessionTemplate'),
      getTranslations('actions.training'),
    ]);
    try {
      const template = await selectTemplate(team_id, template_id);
      if (!template) return ResponseFactory.error(t('notFound'));

      const coach = await selectTeamHeadCoach(team_id);
      if (!coach) return ResponseFactory.error(tTraining('noCoach'));

      const planned = (await planOccurrences(team_id, template, weeks)).filter(
        ({ exists }) => !exists,
      );

      if (planned.length === 0) {
        return ResponseFactory.error(t('nothingNew'));
      }

      await insertSessions(
        planned.map(({ date, min_players }) => ({
          team_id,
          template_id,
          coach_id: coach.id,
          location_id: template.location_id,
          type: template.type,
          date,
          start_time: template.start_time,
          end_time: template.end_time,
          min_players,
          status: SessionStatus.DRAFT,
        })),
      );

      await recordAudit(user, {
        resource: AuditSubject.SESSION_TEMPLATE,
        action: AuditVerb.GENERATE,
        target_id: template_id,
        changes: toChanges(null, { dates: planned.map(({ date }) => date) }),
      });

      revalidate.sessions();

      const blocked = planned.filter(({ conflicts }) =>
        hasBlocking(conflicts),
      ).length;

      return ResponseFactory.success(
        blocked > 0
          ? t('generatedBlocking', { count: planned.length, blocked })
          : t('generated', { count: planned.length }),
      );
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);
