import { ALL } from './constants';
import {
  AccountStatus,
  AssetCondition,
  AttendanceStatus,
  DocumentType,
  LeagueStatus,
  MatchResult,
  MatchStatus,
  SessionStatus,
  SessionType,
  TestTypeUnit,
  UserState,
} from './enum';
import {
  colorRank,
  deriveDateStatus,
  getColor,
  isLowerBetter,
  matchResult,
  plainTextLength,
} from './helper';

describe('getColor', () => {
  const cases = [
    { value: ALL.value, expected: 'blue' },
    { value: null, expected: 'gray' },
    { value: undefined, expected: 'gray' },
    { value: 'unrecognized_value', expected: 'black' },
    // AccountStatus
    { value: AccountStatus.NO_EMAIL, expected: 'gray' },
    { value: AccountStatus.INVITED, expected: 'blue' },
    { value: AccountStatus.LINK_EXPIRED, expected: 'orange' },
    { value: AccountStatus.ACTIVATED, expected: 'green' },
    // UserState
    { value: UserState.ACTIVE, expected: 'green' },
    { value: UserState.TEMPORARILY_ABSENT, expected: 'orange' },
    { value: UserState.INACTIVE, expected: 'red' },
    { value: UserState.UNKNOWN, expected: 'gray' },
    // AssetCondition
    { value: AssetCondition.GOOD, expected: 'green' },
    { value: AssetCondition.FAIR, expected: 'orange' },
    { value: AssetCondition.POOR, expected: 'red' },
    { value: AssetCondition.OBSOLETE, expected: 'gray' },
    // LeagueStatus
    { value: LeagueStatus.UPCOMING, expected: 'orange' },
    { value: LeagueStatus.ONGOING, expected: 'green' },
    { value: LeagueStatus.ENDED, expected: 'red' },
    // MatchResult
    { value: MatchResult.WIN, expected: 'green' },
    { value: MatchResult.LOSS, expected: 'red' },
    { value: MatchResult.DRAW, expected: 'gray' },
    // MatchStatus shares its values, and so its colors, with SessionStatus
    { value: MatchStatus.SCHEDULED, expected: 'orange' },
    { value: MatchStatus.COMPLETED, expected: 'gray' },
    { value: MatchStatus.CANCELLED, expected: 'red' },
    // AttendanceStatus
    { value: AttendanceStatus.ON_TIME, expected: 'green' },
    { value: AttendanceStatus.ABSENT, expected: 'red' },
    { value: AttendanceStatus.LATE, expected: 'orange' },
    // SessionStatus
    { value: SessionStatus.SCHEDULED, expected: 'orange' },
    { value: SessionStatus.ACTIVE, expected: 'green' },
    { value: SessionStatus.COMPLETED, expected: 'gray' },
    { value: SessionStatus.CANCELLED, expected: 'red' },
    { value: SessionStatus.DRAFT, expected: 'purple' },
    // SessionType
    { value: SessionType.TRAINING, expected: 'blue' },
    { value: SessionType.MATCH_PREP, expected: 'pink' },
    { value: SessionType.FITNESS, expected: 'cyan' },
    { value: SessionType.RECOVERY, expected: 'teal' },
    // DocumentType
    { value: DocumentType.ALBUM, expected: 'blue' },
    { value: DocumentType.VIDEO, expected: 'purple' },
    { value: DocumentType.TACTIC, expected: 'orange' },
    { value: DocumentType.FILE, expected: 'gray' },
  ];

  test.each(cases)('returns $expected for $value', ({ value, expected }) => {
    expect(getColor(value)).toBe(expected);
  });
});

describe('colorRank', () => {
  const cases = [
    { value: 80, expected: 'green' },
    { value: 50, expected: 'orange' },
    { value: 0, expected: 'red' },
  ];

  test.each(cases)('returns $expected for $value', ({ value, expected }) => {
    expect(colorRank(value as number)).toBe(expected);
  });
});

describe('matchResult', () => {
  test.each([
    [2, 1, MatchResult.WIN],
    [1, 2, MatchResult.LOSS],
    [1, 1, MatchResult.DRAW],
  ])('%d - %d is a %s', (home, away, expected) => {
    expect(matchResult(home, away)).toBe(expected);
  });
});

describe('isLowerBetter', () => {
  test('only timed tests improve downwards', () => {
    expect(isLowerBetter(TestTypeUnit.SECONDS)).toBe(true);
    expect(isLowerBetter(TestTypeUnit.METERS)).toBe(false);
  });
});

describe('deriveDateStatus', () => {
  const TODAY = new Date('2026-06-15T12:00:00Z');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(TODAY);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const cases = [
    {
      description: 'start date is still ahead',
      start_date: '2026-07-01',
      end_date: '2026-08-01',
      expected: LeagueStatus.UPCOMING,
    },
    {
      description: 'today sits between the dates',
      start_date: '2026-06-01',
      end_date: '2026-07-01',
      expected: LeagueStatus.ONGOING,
    },
    {
      description: 'end date has passed',
      start_date: '2026-01-01',
      end_date: '2026-05-01',
      expected: LeagueStatus.ENDED,
    },
    {
      description: 'the league starts today',
      start_date: '2026-06-15',
      end_date: '2026-07-01',
      expected: LeagueStatus.ONGOING,
    },
  ];

  test.each(cases)(
    'returns $expected when $description',
    ({ start_date, end_date, expected }) => {
      expect(deriveDateStatus(start_date, end_date)).toBe(expected);
    },
  );
});

describe('plainTextLength', () => {
  test('counts the text of an empty document as nothing', () => {
    expect(plainTextLength('')).toBe(0);
    expect(plainTextLength('<p></p>')).toBe(0);
  });

  test('ignores tags and their attributes', () => {
    expect(plainTextLength('<p><strong>Bring spares</strong></p>')).toBe(12);
    expect(
      plainTextLength(
        '<p><a href="https://example.com/a/long/url">link</a></p>',
      ),
    ).toBe(4);
  });

  test('joins paragraphs without inventing separators, as TipTap counts them', () => {
    expect(plainTextLength('<p>ab</p><p>cd</p>')).toBe(4);
  });

  test('counts an escaped entity as the single character it renders', () => {
    expect(plainTextLength('<p>a &amp; b</p>')).toBe(5);
    expect(plainTextLength('<p>&lt;tag&gt;</p>')).toBe(5);
  });
});
