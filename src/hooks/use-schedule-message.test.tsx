import type { PropsWithChildren } from 'react';
import { renderHook } from '@testing-library/react';

import type { ScheduleEvent, ScheduleNotice } from '@/lib/schedule-notice';

import type { Locale } from '@/i18n/config';
import { Providers } from '@/test/utilities';

import useScheduleMessage from './use-schedule-message';

const message = (notice: ScheduleNotice, locale: Locale = 'en') =>
  renderHook(() => useScheduleMessage(), {
    wrapper: ({ children }: PropsWithChildren) => (
      <Providers locale={locale}>{children}</Providers>
    ),
  })
    .result.current(notice)
    .split('\n');

const SESSION: ScheduleEvent = {
  date: '2026-12-24',
  start: '20:00',
  end: '22:00',
  venue: 'Court A',
  opponent: null,
};
const MATCH: ScheduleEvent = {
  ...SESSION,
  end: null,
  venue: null,
  opponent: 'Hanoi',
};
const upcoming = (...events: Array<ScheduleEvent>): ScheduleNotice => ({
  kind: 'upcoming',
  events,
});
const { origin } = window.location;

describe('useScheduleMessage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 22, 9));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('describes one session, with a link to its day', () => {
    expect(message(upcoming(SESSION))).toEqual([
      '🏀 Training',
      'Thursday 24/12, 20:00 - 22:00, Court A',
      `Details: ${origin}/training?from=2026-12-24&to=2026-12-24`,
    ]);
  });

  test('says today and tomorrow', () => {
    const [today] = message(upcoming({ ...SESSION, date: '2026-12-22' }));
    const [tomorrow] = message(upcoming({ ...MATCH, date: '2026-12-23' }));

    expect(today).toBe('🏀 Training today');
    expect(tomorrow).toBe('🏀 Match vs Hanoi tomorrow');
  });

  test('lists several sessions in date order', () => {
    const later = { ...SESSION, date: '2026-12-26' };

    expect(message(upcoming(later, SESSION))).toEqual([
      '🏀 Training schedule',
      '• Thursday 24/12, 20:00 - 22:00, Court A',
      '• Saturday 26/12, 20:00 - 22:00, Court A',
      `Details: ${origin}/training?from=2026-12-24&to=2026-12-26`,
    ]);
  });

  test('shows a match before and after a change', () => {
    expect(
      message({
        kind: 'changed',
        before: MATCH,
        after: { ...MATCH, start: '18:00', venue: 'Court B' },
      }),
    ).toEqual([
      '🔄 Match vs Hanoi changed',
      'Was: Thursday 24/12, 20:00, court to be confirmed',
      'Now: Thursday 24/12, 18:00, Court B',
      `Details: ${origin}/matches?from=2026-12-24&to=2026-12-24`,
    ]);
  });

  test('announces a cancellation in Vietnamese', () => {
    expect(message({ kind: 'cancelled', event: SESSION }, 'vi')).toEqual([
      '❌ Hủy: Buổi tập',
      'Thứ Năm 24/12, 20:00 - 22:00, Court A',
    ]);
  });
});
