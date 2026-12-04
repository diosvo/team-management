import type { PropsWithChildren } from 'react';
import { renderHook } from '@testing-library/react';

import type { Conflict } from '@/lib/schedule';

import type { Locale } from '@/i18n/config';
import { Providers } from '@/test/utilities';

import useConflictMessage from './use-conflict-message';

const render = (locale: Locale = 'en') =>
  renderHook(() => useConflictMessage(), {
    wrapper: ({ children }: PropsWithChildren) => (
      <Providers locale={locale}>{children}</Providers>
    ),
  }).result.current;

describe('useConflictMessage', () => {
  test.each<[Conflict, string]>([
    [
      {
        code: 'team_overlap',
        severity: 'blocking',
        values: { type: 'match_prep', time: '19:00-21:00' },
      },
      'Overlaps another match prep session (19:00-21:00): players and coach would be double-booked.',
    ],
    [
      {
        code: 'venue_clash',
        severity: 'blocking',
        values: { kind: 'session', team: 'U18', time: '10:00-12:00' },
      },
      'Venue is booked by U18 (10:00-12:00).',
    ],
    [
      {
        code: 'venue_clash',
        severity: 'blocking',
        values: { kind: 'match', time: '20:00' },
      },
      'Venue hosts a match at 20:00.',
    ],
    [
      {
        code: 'coach_clash',
        severity: 'blocking',
        values: { team: null, time: '18:00-19:00' },
      },
      'Coach is already leading another team (18:00-19:00).',
    ],
    [
      {
        code: 'players_on_leave',
        severity: 'warning',
        values: { count: 2, names: 'An, Binh' },
      },
      '2 players on leave: An, Binh.',
    ],
    [
      {
        code: 'below_threshold',
        severity: 'warning',
        values: { available: 1, needed: 6 },
      },
      'Only 1 player available, 6 needed.',
    ],
    [{ code: 'no_venue', severity: 'warning' }, 'No venue is set yet.'],
  ])('renders %j in English', (conflict, expected) => {
    expect(render()(conflict)).toBe(expected);
  });

  test('renders in Vietnamese', () => {
    const message = render('vi');

    expect(
      message({
        code: 'coach_clash',
        severity: 'blocking',
        values: { team: null, time: '18:00-19:00' },
      }),
    ).toBe('HLV đang dẫn dắt đội khác (18:00-19:00).');
    expect(
      message({
        code: 'team_overlap',
        severity: 'blocking',
        values: { type: 'fitness', time: '19:00-21:00' },
      }),
    ).toContain('thể lực');
  });
});
