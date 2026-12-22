import { RepeatUnit, SessionStatus, SessionType } from '@/utils/enum';

import { EMPTY_SCHEDULE_CONTEXT } from '@/lib/schedule';

import { revalidate } from '@/actions/cache';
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
  updateTemplateWithSessions,
} from '@/db/session-template';
import { selectTeamHeadCoach } from '@/db/user';
import type { SessionTemplate } from '@/drizzle/schema';
import type { UpsertTemplateSchemaValues } from '@/schemas/training';
import {
  mockWithAuth,
  mockWithResource,
  mockWithResourceAction,
} from '@/test/mocks/auth';
import { MOCK_TEAM } from '@/test/mocks/team';
import { MOCK_COACH_WITH_NAME } from '@/test/mocks/user';

import {
  createSessionsFromTemplate,
  getTemplateImpact,
  getTemplatePreview,
  getTemplates,
  removeTemplate,
  upsertTemplate,
} from './session-template';

vi.mock('./auth', () => ({
  withAuth: mockWithAuth,
  withResource: mockWithResource,
}));

vi.mock('@/db/session-template', () => ({
  selectTemplates: vi.fn(),
  selectTemplate: vi.fn(),
  insertTemplate: vi.fn(),
  updateTemplate: vi.fn(),
  updateTemplateWithSessions: vi.fn(),
  deleteTemplate: vi.fn(),
  selectUpcomingTemplateSessions: vi.fn(),
  selectTemplateSessionDates: vi.fn(),
  insertSessions: vi.fn(),
}));

vi.mock('@/db/schedule', () => ({
  selectScheduleContext: vi.fn(),
}));

vi.mock('@/db/user', () => ({
  selectTeamHeadCoach: vi.fn(),
}));

vi.mock('@/db/pg-error', () => ({
  getDbErrorMessage: vi.fn(),
}));

vi.mock('@/actions/cache', () => ({
  revalidate: {
    sessions: vi.fn(),
    templates: vi.fn(),
  },
}));

const LOCATION_ID = '6f1c1c3e-1b6a-4c11-9d6e-6a1b2c3d4e5f';

// Monday 2 November 2026, with a session already generated that week.
const TEMPLATE: SessionTemplate = {
  template_id: 'template-1',
  team_id: MOCK_TEAM.team_id,
  location_id: LOCATION_ID,
  name: 'Monday team training',
  type: SessionType.TRAINING,
  repeat_every: 1,
  repeat_unit: RepeatUnit.WEEK,
  days_of_week: [1],
  start_time: '19:00:00',
  end_time: '21:00:00',
  is_active: true,
  created_at: new Date('2026-01-01'),
  updated_at: new Date('2026-01-01'),
};

const VALUES: UpsertTemplateSchemaValues = {
  name: TEMPLATE.name,
  type: TEMPLATE.type,
  repeat_every: TEMPLATE.repeat_every,
  repeat_unit: TEMPLATE.repeat_unit,
  days_of_week: TEMPLATE.days_of_week,
  start_time: '19:00',
  end_time: '21:00',
  location_id: LOCATION_ID,
  is_active: true,
};

describe('permissions', () => {
  test('scopes to the training resource', () => {
    expect(mockWithResource).toHaveBeenCalledWith('training');
  });

  test.each([
    [['create', 'edit'], 'upsert'],
    [['delete'], 'remove'],
    [['create'], 'preview', false],
    [['create'], 'generate'],
  ])('requires %j for %s', (actions, name, ...limit) => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      actions,
      expect.objectContaining({ name }),
      ...limit,
    );
  });
});

describe('Session Template Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Tuesday 3 November 2026
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 3, 9));

    vi.mocked(selectTemplate).mockResolvedValue(TEMPLATE);
    vi.mocked(selectTeamHeadCoach).mockResolvedValue(MOCK_COACH_WITH_NAME);
    vi.mocked(selectScheduleContext).mockResolvedValue({
      ...EMPTY_SCHEDULE_CONTEXT,
      roster_size: 12,
    });
    vi.mocked(selectTemplateSessionDates).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('getTemplates', () => {
    test('lists the templates of the team', async () => {
      vi.mocked(selectTemplates).mockResolvedValue([]);

      expect(await getTemplates()).toEqual([]);
      expect(selectTemplates).toHaveBeenCalledWith(MOCK_TEAM.team_id);
    });
  });

  describe('getTemplatePreview', () => {
    test('lists upcoming dates, never the past', async () => {
      const preview = await getTemplatePreview(TEMPLATE.template_id, 3);

      // This week's Monday has passed, so 3 weeks land on 2 dates.
      expect(preview.map(({ date }) => date)).toEqual([
        '2026-11-09',
        '2026-11-16',
      ]);
      expect(preview.every(({ exists }) => !exists)).toBe(true);
      expect(preview[0]!.conflicts).toEqual([]);
    });

    test('marks dates and covered weeks that already have a session', async () => {
      // Moved to the Wednesday of that week: still counts as generated.
      vi.mocked(selectTemplateSessionDates).mockResolvedValue(['2026-11-11']);

      const preview = await getTemplatePreview(TEMPLATE.template_id, 3);

      expect(preview[0]).toMatchObject({
        date: '2026-11-09',
        exists: true,
        conflicts: [expect.objectContaining({ code: 'duplicate' })],
      });
      expect(preview[1]!.exists).toBe(false);
    });

    test('daily templates only skip the dates already generated', async () => {
      vi.mocked(selectTemplate).mockResolvedValue({
        ...TEMPLATE,
        repeat_unit: RepeatUnit.DAY,
        days_of_week: [],
        created_at: new Date(2026, 10, 3),
      });
      vi.mocked(selectTemplateSessionDates).mockResolvedValue(['2026-11-04']);

      const preview = await getTemplatePreview(TEMPLATE.template_id, 1);

      expect(
        preview.filter(({ exists }) => exists).map(({ date }) => date),
      ).toEqual(['2026-11-04']);
      expect(preview).toHaveLength(6);
    });

    test('flags conflicts on each date', async () => {
      vi.mocked(selectScheduleContext).mockResolvedValue({
        ...EMPTY_SCHEDULE_CONTEXT,
        // Half of 1 needs 1 player, and An is away.
        roster_size: 1,
        leaves: { '2026-11-09': [{ player_id: 'p1', name: 'An' }] },
      });

      const [first] = await getTemplatePreview(TEMPLATE.template_id, 2);

      expect(first!.conflicts.map(({ code }) => code)).toEqual([
        'players_on_leave',
        'below_threshold',
      ]);
    });

    test('plans at least one week, with or without a head coach', async () => {
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(null);

      // This week's Monday has passed, so one week has no date left.
      expect(await getTemplatePreview(TEMPLATE.template_id, 0)).toEqual([]);
      expect(await getTemplatePreview(TEMPLATE.template_id, 2)).toHaveLength(1);
    });

    test('returns nothing for a template of another team', async () => {
      vi.mocked(selectTemplate).mockResolvedValue(undefined);

      expect(await getTemplatePreview('unknown', 4)).toEqual([]);
    });
  });

  describe('createSessionsFromTemplate', () => {
    test('creates the missing weeks as drafts linked to the template', async () => {
      vi.mocked(selectTemplateSessionDates).mockResolvedValue(['2026-11-09']);

      const result = await createSessionsFromTemplate(TEMPLATE.template_id, 3);

      expect(insertSessions).toHaveBeenCalledWith([
        {
          team_id: MOCK_TEAM.team_id,
          template_id: TEMPLATE.template_id,
          coach_id: MOCK_COACH_WITH_NAME.id,
          location_id: LOCATION_ID,
          type: SessionType.TRAINING,
          date: '2026-11-16',
          start_time: '19:00:00',
          end_time: '21:00:00',
          // Half the roster of 12.
          min_players: 6,
          status: SessionStatus.DRAFT,
        },
      ]);
      expect(revalidate.sessions).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Created 1 draft session',
      });
    });

    test('caps the window', async () => {
      await createSessionsFromTemplate(TEMPLATE.template_id, 500);

      expect(vi.mocked(insertSessions).mock.calls[0]![0]).toHaveLength(25);
    });

    test('says so when every week is already generated', async () => {
      vi.mocked(selectTemplateSessionDates).mockResolvedValue([
        '2026-11-09',
        '2026-11-16',
      ]);

      const result = await createSessionsFromTemplate(TEMPLATE.template_id, 3);

      expect(insertSessions).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Nothing new to generate for these weeks',
      });
    });

    test('reports how many of the drafts are blocked', async () => {
      vi.mocked(selectScheduleContext).mockResolvedValue({
        ...EMPTY_SCHEDULE_CONTEXT,
        sessions: [
          {
            session_id: 'other',
            team_id: MOCK_TEAM.team_id,
            coach_id: null,
            location_id: null,
            type: SessionType.TRAINING,
            date: '2026-11-09',
            start_time: '19:00:00',
            end_time: '21:00:00',
            status: SessionStatus.SCHEDULED,
            min_players: null,
            team: null,
          },
        ],
      });

      const result = await createSessionsFromTemplate(TEMPLATE.template_id, 3);

      expect(result.success).toBe(true);
      expect(result.message).toMatch(/2 .*1 /);
    });

    test('errors for a template of another team', async () => {
      vi.mocked(selectTemplate).mockResolvedValue(undefined);

      expect(await createSessionsFromTemplate('unknown', 3)).toEqual({
        success: false,
        message: 'Template not found',
      });
    });

    test('reports database errors', async () => {
      vi.mocked(insertSessions).mockRejectedValueOnce(new Error('boom'));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'boom',
        constraint: null,
      });

      expect(await createSessionsFromTemplate(TEMPLATE.template_id, 3)).toEqual(
        { success: false, message: 'boom' },
      );
    });

    test('needs a head coach', async () => {
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(null);

      const result = await createSessionsFromTemplate(TEMPLATE.template_id, 3);

      expect(result).toEqual({
        success: false,
        message: 'No coach assigned to the team',
      });
    });
  });

  describe('upsertTemplate', () => {
    test('creates a template for the team', async () => {
      const result = await upsertTemplate('', VALUES);

      expect(insertTemplate).toHaveBeenCalledWith({
        ...VALUES,
        team_id: MOCK_TEAM.team_id,
      });
      expect(revalidate.templates).toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test('rejects invalid values', async () => {
      const result = await upsertTemplate('', {
        ...VALUES,
        end_time: '18:00',
      });

      expect(insertTemplate).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'End time must be after start time',
      });
    });

    test('translates generic validation messages', async () => {
      const result = await upsertTemplate('', { ...VALUES, repeat_every: 0 });

      expect(result.success).toBe(false);
      expect(result.message).toEqual(expect.any(String));
    });

    test('carries a cleared venue over', async () => {
      vi.mocked(updateTemplateWithSessions).mockResolvedValue(1);

      await upsertTemplate(
        TEMPLATE.template_id,
        { ...VALUES, location_id: undefined },
        { applyToUpcoming: true },
      );

      expect(updateTemplateWithSessions).toHaveBeenCalledWith(
        TEMPLATE.template_id,
        expect.anything(),
        expect.objectContaining({ location_id: null }),
        '2026-11-03',
      );
    });

    test('updates only the template unless asked to carry over', async () => {
      const result = await upsertTemplate(TEMPLATE.template_id, VALUES);

      expect(updateTemplate).toHaveBeenCalledWith(TEMPLATE.template_id, VALUES);
      expect(updateTemplateWithSessions).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Updated session template',
      });
    });

    test('carries changes over to upcoming sessions, keeping their dates', async () => {
      vi.mocked(updateTemplateWithSessions).mockResolvedValue(2);
      const values = { ...VALUES, days_of_week: [3], start_time: '18:00' };

      const result = await upsertTemplate(TEMPLATE.template_id, values, {
        applyToUpcoming: true,
      });

      expect(updateTemplateWithSessions).toHaveBeenCalledWith(
        TEMPLATE.template_id,
        values,
        {
          type: SessionType.TRAINING,
          start_time: '18:00',
          end_time: '21:00',
          location_id: LOCATION_ID,
        },
        '2026-11-03',
      );
      expect(updateTemplate).not.toHaveBeenCalled();
      expect(revalidate.sessions).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Updated template and 2 upcoming sessions',
      });
    });

    test('says so when there are no upcoming sessions to carry over to', async () => {
      vi.mocked(updateTemplateWithSessions).mockResolvedValue(0);

      const result = await upsertTemplate(TEMPLATE.template_id, VALUES, {
        applyToUpcoming: true,
      });

      expect(revalidate.sessions).not.toHaveBeenCalled();
      expect(result.message).toBe('Updated session template');
    });

    test('refreshes nothing when carrying over fails', async () => {
      vi.mocked(updateTemplateWithSessions).mockRejectedValue(new Error('x'));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'Failed',
        constraint: null,
      });

      const result = await upsertTemplate(TEMPLATE.template_id, VALUES, {
        applyToUpcoming: true,
      });

      expect(result).toEqual({ success: false, message: 'Failed' });
      expect(revalidate.templates).not.toHaveBeenCalled();
      expect(revalidate.sessions).not.toHaveBeenCalled();
    });

    test('needs a weekday when repeating by week', async () => {
      const result = await upsertTemplate('', { ...VALUES, days_of_week: [] });

      expect(insertTemplate).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Pick at least one day.',
      });
    });

    test('errors for a template of another team', async () => {
      vi.mocked(selectTemplate).mockResolvedValue(undefined);

      const result = await upsertTemplate('unknown', VALUES);

      expect(updateTemplate).not.toHaveBeenCalled();
      expect(result).toEqual({ success: false, message: 'Template not found' });
    });

    test('reports database errors', async () => {
      vi.mocked(insertTemplate).mockRejectedValue(new Error('boom'));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'boom',
        constraint: null,
      });

      expect(await upsertTemplate('', VALUES)).toEqual({
        success: false,
        message: 'boom',
      });
    });
  });

  describe('getTemplateImpact', () => {
    test('lists upcoming sessions from today', async () => {
      vi.mocked(selectUpcomingTemplateSessions).mockResolvedValue([]);

      await getTemplateImpact(TEMPLATE.template_id);

      expect(selectUpcomingTemplateSessions).toHaveBeenCalledWith(
        TEMPLATE.template_id,
        '2026-11-03',
      );
    });

    test('is empty for a template of another team', async () => {
      vi.mocked(selectTemplate).mockResolvedValue(undefined);

      expect(await getTemplateImpact('unknown')).toEqual([]);
      expect(selectUpcomingTemplateSessions).not.toHaveBeenCalled();
    });
  });

  describe('removeTemplate', () => {
    test('deletes and revalidates', async () => {
      const result = await removeTemplate(TEMPLATE.template_id);

      expect(deleteTemplate).toHaveBeenCalledWith(TEMPLATE.template_id);
      expect(revalidate.templates).toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test('reports database errors with a short id', async () => {
      vi.mocked(deleteTemplate).mockRejectedValue(new Error('boom'));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'boom',
        constraint: null,
      });

      expect(await removeTemplate(TEMPLATE.template_id)).toEqual({
        success: false,
        message: 'boom (id: template)',
      });
    });
  });
});
