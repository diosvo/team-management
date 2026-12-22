import { SessionStatus } from '@/utils/enum';

import {
  fromMatch,
  fromSession,
  isShareable,
  toNotice,
} from './schedule-notice';

const SESSION = {
  date: '2026-12-24',
  start_time: '20:00:00',
  end_time: '22:00:00',
  location: { name: 'Court A' },
};
const EVENT = {
  date: '2026-12-24',
  start: '20:00',
  end: '22:00',
  venue: 'Court A',
  opponent: null,
};
const SAVED = { ...EVENT, status: SessionStatus.SCHEDULED as string };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 22, 9));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('events', () => {
  test('drops the seconds and the joined rows', () => {
    expect(fromSession(SESSION)).toEqual(EVENT);
    expect(
      fromMatch({
        date: '2026-12-24',
        time: '19:30:00',
        away_team: { name: 'Hanoi' },
        location: null,
      }),
    ).toEqual({
      date: '2026-12-24',
      start: '19:30',
      end: null,
      venue: null,
      opponent: 'Hanoi',
    });
  });

  test('has no venue when none is set', () => {
    expect(fromSession({ ...SESSION, location: null }).venue).toBeNull();
  });
});

describe('isShareable', () => {
  test.each([
    ['2026-12-22', SessionStatus.SCHEDULED, true],
    ['2026-12-21', SessionStatus.SCHEDULED, false],
    ['2026-12-24', SessionStatus.DRAFT, false],
  ])('%s %s: %s', (date, status, expected) => {
    expect(isShareable({ date, status })).toBe(expected);
  });
});

describe('toNotice', () => {
  test('announces a new scheduled session', () => {
    expect(toNotice(null, SAVED)).toEqual({
      kind: 'upcoming',
      events: [SAVED],
    });
  });

  test('announces a draft once it is scheduled', () => {
    const draft = { ...SAVED, status: SessionStatus.DRAFT };

    expect(toNotice(draft, SAVED)?.kind).toBe('upcoming');
  });

  test.each([
    ['date', { date: '2026-12-25' }],
    ['time', { start: '19:00' }],
    ['venue', { venue: 'Court B' }],
  ])('reports a new %s', (_, change) => {
    const after = { ...SAVED, ...change };

    expect(toNotice(SAVED, after)).toEqual({
      kind: 'changed',
      before: SAVED,
      after,
    });
  });

  test('cancels with the details the team already has', () => {
    const after = {
      ...SAVED,
      start: '18:00',
      status: SessionStatus.CANCELLED,
    };

    expect(toNotice(SAVED, after)).toEqual({ kind: 'cancelled', event: SAVED });
  });

  test.each([
    ['nothing changed', SAVED, SAVED],
    [
      'a draft moved',
      { ...SAVED, status: 'draft' },
      { ...SAVED, status: 'draft', start: '18:00' },
    ],
    [
      'a draft was cancelled',
      { ...SAVED, status: 'draft' },
      { ...SAVED, status: 'cancelled' },
    ],
    [
      'a past session was cancelled',
      { ...SAVED, date: '2026-12-01' },
      { ...SAVED, date: '2026-12-01', status: 'cancelled' },
    ],
    ['it was completed', SAVED, { ...SAVED, status: 'completed' }],
  ])('stays quiet when %s', (_, before, after) => {
    expect(toNotice(before, after)).toBeNull();
  });
});
