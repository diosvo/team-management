import { cookies, headers } from 'next/headers';

import { Interval, ReportTrigger } from '@/utils/enum';

import { renderReportPdf } from '@/lib/report';
import { executeSchedule } from '@/lib/report-schedule';
import { requestOrigin } from '@/lib/request';
import { sendEmail } from '@/lib/resend';

import {
  deleteReportSchedules,
  insertReportSchedule,
  selectReportHistory,
  selectReportRecipients,
  selectReportSchedule,
  selectReportSchedules,
  updateReportSchedule,
} from '@/db/report';
import type { UpsertReportScheduleValues } from '@/schemas/report';
import {
  mockWithAuth,
  mockWithResource,
  resetMockAuthUser,
  setMockAuthUser,
} from '@/test/mocks/auth';
import {
  MOCK_REPORT_HISTORY,
  MOCK_REPORT_RECIPIENTS,
  MOCK_REPORT_SCHEDULE,
} from '@/test/mocks/report';
import { MOCK_TEAM } from '@/test/mocks/team';
import { MOCK_USER } from '@/test/mocks/user';

import {
  getReportHistory,
  getReportRecipients,
  getReportSchedules,
  removeReportSchedules,
  runReportNow,
  sendReportEmail,
  toggleReportSchedule,
  upsertReportSchedule,
} from './report';

vi.mock('./auth', () => ({
  withAuth: mockWithAuth,
  withResource: mockWithResource,
}));

vi.mock('@/db/report', () => ({
  selectReportRecipients: vi.fn(),
  selectReportSchedules: vi.fn(),
  selectReportHistory: vi.fn(),
  selectReportSchedule: vi.fn(),
  insertReportSchedule: vi.fn(),
  updateReportSchedule: vi.fn(),
  deleteReportSchedules: vi.fn(),
}));

vi.mock('@/db/pg-error', () => ({
  getDbErrorMessage: vi.fn(() => ({ message: 'db error' })),
}));

vi.mock('@/lib/report-schedule', () => ({
  computeNextRun: vi.fn(() => new Date('2026-08-01T01:00:00Z')),
  executeSchedule: vi.fn(),
}));

vi.mock('@/lib/report', () => ({
  dashboardPath: vi.fn(() => '/dashboard?from=2026-01-01&to=2026-01-31'),
  renderReportPdf: vi.fn(),
}));

vi.mock('@/lib/request', () => ({
  requestOrigin: vi.fn(),
}));

vi.mock('@/actions/cache', () => ({
  revalidate: { reports: vi.fn() },
}));

vi.mock('@/lib/resend', () => ({
  sendEmail: vi.fn(),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn(),
  cookies: vi.fn(),
}));

const { schedule_id, recipients } = MOCK_REPORT_SCHEDULE;

describe('Report Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getReportRecipients', () => {
    test('calls fetchReportRecipients with team_id', async () => {
      vi.mocked(selectReportRecipients).mockResolvedValue(
        MOCK_REPORT_RECIPIENTS,
      );

      const result = await getReportRecipients();

      expect(selectReportRecipients).toHaveBeenCalledWith(MOCK_TEAM.team_id);
      expect(result).toEqual(MOCK_REPORT_RECIPIENTS);
    });

    test('returns empty array when no recipients exist', async () => {
      vi.mocked(selectReportRecipients).mockResolvedValue([]);

      const result = await getReportRecipients();

      expect(result).toEqual([]);
    });

    test('propagates errors from fetchReportRecipients', async () => {
      const message = 'Database error';
      vi.mocked(selectReportRecipients).mockRejectedValue(new Error(message));

      await expect(getReportRecipients()).rejects.toThrow(message);
    });

    test('returns an empty array without querying when the user has no team', async () => {
      setMockAuthUser({ ...MOCK_USER, team_id: '' });

      const result = await getReportRecipients();

      expect(result).toEqual([]);
      expect(selectReportRecipients).not.toHaveBeenCalled();

      resetMockAuthUser();
    });
  });

  describe('sendReportEmail', () => {
    const RANGE = { from: '2026-01-01', to: '2026-01-31' };
    const mockCookies = {
      getAll: vi.fn(() => [{ name: 'session', value: 'abc', extra: 'x' }]),
    };

    beforeEach(() => {
      vi.mocked(selectReportRecipients).mockResolvedValue(
        MOCK_REPORT_RECIPIENTS,
      );
      vi.mocked(headers).mockResolvedValue({} as never);
      vi.mocked(cookies).mockResolvedValue(mockCookies as never);
      vi.mocked(requestOrigin).mockReturnValue({
        host: 'example.com',
        origin: 'https://example.com',
      });
      vi.mocked(renderReportPdf).mockResolvedValue(Buffer.from('pdf'));
    });

    test('renders the PDF on the server and mails only teammates', async () => {
      const result = await sendReportEmail({
        ...RANGE,
        recipients: [...recipients, 'outsider@evil.test'],
      });

      expect(selectReportRecipients).toHaveBeenCalledWith(MOCK_TEAM.team_id);
      expect(renderReportPdf).toHaveBeenCalledWith(
        expect.objectContaining({
          origin: 'https://example.com',
          cookies: [{ name: 'session', value: 'abc' }],
        }),
      );
      expect(sendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: recipients,
          subject: 'Analytics Overview Report',
          attachments: [
            {
              content: Buffer.from('pdf').toString('base64'),
              filename: 'sgr-report-2026-01-01-2026-01-31.pdf',
            },
          ],
        }),
      );
      expect(result.success).toBe(true);
    });

    test('rejects a payload that fails validation', async () => {
      const result = await sendReportEmail({
        from: 'not-a-date',
        to: RANGE.to,
        recipients,
      });

      expect(result).toEqual({ success: false, message: 'Invalid request' });
      expect(sendEmail).not.toHaveBeenCalled();
    });

    test('refuses when no recipient belongs to the team', async () => {
      const result = await sendReportEmail({
        ...RANGE,
        recipients: ['outsider@evil.test'],
      });

      expect(result).toEqual({
        success: false,
        message: 'Pick at least one member of your team',
      });
      expect(renderReportPdf).not.toHaveBeenCalled();
      expect(sendEmail).not.toHaveBeenCalled();
    });

    test('returns an error when the origin is unknown', async () => {
      vi.mocked(requestOrigin).mockReturnValue(null);

      const result = await sendReportEmail({ ...RANGE, recipients });

      expect(result).toEqual({
        success: false,
        message: 'Unable to determine the request origin',
      });
    });

    test('returns a generic error when rendering or sending fails', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(sendEmail).mockRejectedValue(new Error('network down'));

      const result = await sendReportEmail({ ...RANGE, recipients });

      expect(result).toEqual({
        success: false,
        message: 'Unable to generate the report. Please try again later',
      });
      spy.mockRestore();
    });
  });

  describe('upsertReportSchedule', () => {
    const INPUT: UpsertReportScheduleValues = {
      interval: Interval.LAST_MONTH,
      recipients,
    };

    test('inserts a new schedule with a precomputed next run', async () => {
      const result = await upsertReportSchedule('', INPUT);

      expect(insertReportSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          ...INPUT,
          team_id: MOCK_TEAM.team_id,
          next_run_at: expect.any(Date),
        }),
      );
      expect(updateReportSchedule).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test('updates an existing schedule when an id is given', async () => {
      const result = await upsertReportSchedule(schedule_id, INPUT);

      expect(updateReportSchedule).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        schedule_id,
        expect.objectContaining({ interval: INPUT.interval }),
      );
      expect(insertReportSchedule).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test('returns an error response when the db throws', async () => {
      vi.mocked(insertReportSchedule).mockRejectedValueOnce(new Error('boom'));

      const result = await upsertReportSchedule('', INPUT);

      expect(result.success).toBe(false);
      expect(result.message).toBe('db error');
    });
  });

  describe('getReportSchedules', () => {
    test('fetches schedules scoped to the team', async () => {
      vi.mocked(selectReportSchedules).mockResolvedValue([
        MOCK_REPORT_SCHEDULE,
      ]);

      const result = await getReportSchedules();

      expect(selectReportSchedules).toHaveBeenCalledWith(MOCK_TEAM.team_id);
      expect(result).toEqual([MOCK_REPORT_SCHEDULE]);
    });
  });

  describe('getReportHistory', () => {
    test('fetches history scoped to the team', async () => {
      vi.mocked(selectReportHistory).mockResolvedValue([MOCK_REPORT_HISTORY]);

      const result = await getReportHistory();

      expect(selectReportHistory).toHaveBeenCalledWith(MOCK_TEAM.team_id);
      expect(result).toEqual([MOCK_REPORT_HISTORY]);
    });
  });

  describe('toggleReportSchedule', () => {
    test('updates the enabled flag', async () => {
      const result = await toggleReportSchedule(schedule_id, false);

      expect(updateReportSchedule).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        schedule_id,
        { enabled: false, next_run_at: undefined },
      );
      expect(result.success).toBe(true);
    });

    test('recomputes next_run_at when re-enabling a known schedule', async () => {
      vi.mocked(selectReportSchedule).mockResolvedValue(MOCK_REPORT_SCHEDULE);

      const result = await toggleReportSchedule(schedule_id, true);

      expect(updateReportSchedule).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        schedule_id,
        { enabled: true, next_run_at: new Date('2026-08-01T01:00:00Z') },
      );
      expect(result.success).toBe(true);
    });

    test('enables without recomputing when the schedule no longer exists', async () => {
      vi.mocked(selectReportSchedule).mockResolvedValue(undefined);

      const result = await toggleReportSchedule(schedule_id, true);

      expect(updateReportSchedule).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        schedule_id,
        { enabled: true, next_run_at: undefined },
      );
      expect(result.success).toBe(true);
    });

    test('returns an error response when the db throws', async () => {
      vi.mocked(updateReportSchedule).mockRejectedValueOnce(new Error('boom'));

      const result = await toggleReportSchedule(schedule_id, false);

      expect(result.success).toBe(false);
    });
  });

  describe('removeReportSchedules', () => {
    test('deletes the schedules', async () => {
      const result = await removeReportSchedules([schedule_id]);

      expect(deleteReportSchedules).toHaveBeenCalledWith(MOCK_TEAM.team_id, [
        schedule_id,
      ]);
      expect(result.success).toBe(true);
    });

    test('returns an error response when the db throws', async () => {
      vi.mocked(deleteReportSchedules).mockRejectedValueOnce(new Error('boom'));

      const result = await removeReportSchedules([schedule_id]);

      expect(result.success).toBe(false);
    });
  });

  describe('runReportNow', () => {
    const mockCookies = {
      getAll: vi.fn(() => [{ name: 'session', value: 'abc', extra: 'x' }]),
    };

    beforeEach(() => {
      vi.mocked(headers).mockResolvedValue({} as never);
      vi.mocked(cookies).mockResolvedValue(mockCookies as never);
      vi.mocked(requestOrigin).mockReturnValue({
        host: 'example.com',
        origin: 'https://example.com',
      });
    });

    test('returns an error when the schedule no longer exists', async () => {
      vi.mocked(selectReportSchedule).mockResolvedValue(undefined);

      const result = await runReportNow(schedule_id);

      expect(result.success).toBe(false);
      expect(executeSchedule).not.toHaveBeenCalled();
    });

    test('returns an error when the request origin is unknown', async () => {
      vi.mocked(selectReportSchedule).mockResolvedValue(MOCK_REPORT_SCHEDULE);
      vi.mocked(requestOrigin).mockReturnValue(null);

      const result = await runReportNow(schedule_id);

      expect(result.success).toBe(false);
      expect(executeSchedule).not.toHaveBeenCalled();
    });

    test('executes the schedule immediately and revalidates on success', async () => {
      vi.mocked(selectReportSchedule).mockResolvedValue(MOCK_REPORT_SCHEDULE);
      vi.mocked(executeSchedule).mockResolvedValue({
        outcome: 'sent',
      } as never);

      const result = await runReportNow(schedule_id);

      expect(executeSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          schedule: MOCK_REPORT_SCHEDULE,
          trigger: ReportTrigger.MANUAL,
          host: 'example.com',
          origin: 'https://example.com',
          session_team_id: MOCK_TEAM.team_id,
          cookies: [{ name: 'session', value: 'abc' }],
        }),
      );
      expect(result.success).toBe(true);
    });

    test('returns the failure message when the run does not send', async () => {
      vi.mocked(selectReportSchedule).mockResolvedValue(MOCK_REPORT_SCHEDULE);
      vi.mocked(executeSchedule).mockResolvedValue({
        outcome: 'failed',
        error: 'puppeteer crashed',
      } as never);

      const result = await runReportNow(schedule_id);

      expect(result.success).toBe(false);
      expect(result.message).toBe('puppeteer crashed');
    });

    test('falls back to a generic message when the run fails without an error', async () => {
      vi.mocked(selectReportSchedule).mockResolvedValue(MOCK_REPORT_SCHEDULE);
      vi.mocked(executeSchedule).mockResolvedValue({
        outcome: 'failed',
      } as never);

      const result = await runReportNow(schedule_id);

      expect(result.success).toBe(false);
    });
  });
});
