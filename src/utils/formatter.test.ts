import {
  formatValueUnit,
  maskId,
  normalize,
  normalizeName,
  pluralize,
  toLabel,
} from './formatter';

describe('formatValueUnit', () => {
  test('returns null when count is 0', () => {
    expect(formatValueUnit(0, 'item')).toBeNull();
  });

  test('returns singular unit when count is 1', () => {
    expect(formatValueUnit(1, 'item')).toBe('item');
  });

  test('returns plural unit when count is greater than 1', () => {
    expect(formatValueUnit(2, 'item')).toBe('items');
    expect(formatValueUnit(10, 'item')).toBe('items');
  });

  test('does not double-pluralize units already ending in "s"', () => {
    expect(formatValueUnit(5, 'pts')).toBe('pts');
    expect(formatValueUnit(1, 'pts')).toBe('pts');
  });

  test('shows symbols and multi-word phrases verbatim (no plural, no hide)', () => {
    expect(formatValueUnit(0, '%')).toBe('%');
    expect(formatValueUnit(50, '%')).toBe('%');
    expect(formatValueUnit(3, 'days remaining')).toBe('days remaining');
  });
});

describe('pluralize', () => {
  test('keeps the singular for one', () => {
    expect(pluralize(1, 'asset')).toBe('1 asset');
  });

  test('adds "s" for zero and many', () => {
    expect(pluralize(0, 'asset')).toBe('0 assets');
    expect(pluralize(3, 'league')).toBe('3 leagues');
  });

  test('adds "es" after sibilant endings', () => {
    expect(pluralize(2, 'match')).toBe('2 matches');
    expect(pluralize(2, 'box')).toBe('2 boxes');
  });

  test('pluralizes the last word of a phrase', () => {
    expect(pluralize(2, 'attendance record')).toBe('2 attendance records');
    expect(pluralize(4, 'test type')).toBe('4 test types');
  });
});

describe('toLabel', () => {
  test.each([
    { value: 'super_admin', expected: 'Super Admin' },
    { value: 'temporarily_absent', expected: 'Temporarily Absent' },
    { value: 'team-rule', expected: 'Team Rule' },
    { value: 'active', expected: 'Active' },
    { value: 'Already Title', expected: 'Already Title' },
    { value: '', expected: '' },
  ])('turns "$value" into "$expected"', ({ value, expected }) => {
    expect(toLabel(value)).toBe(expected);
  });
});

describe('normalize', () => {
  test('strips accents, đ, case and extra spaces', () => {
    expect(normalize('  Đội   Hình  Điểm danh ')).toBe('doi hinh diem danh');
  });
});

describe('normalizeName', () => {
  test.each([
    ['Nguyễn Văn An', 'an nguyen van'],
    ['an nguyen van', 'an nguyen van'],
    ['Lê-Văn', 'le van'],
    ['Đức', 'duc'],
  ])('normalizes %j to %j', (name, expected) => {
    expect(normalizeName(name)).toBe(expected);
  });

  test.each([[''], [null], [undefined]])('is empty for %j', (name) => {
    expect(normalizeName(name)).toBe('');
  });
});

describe('maskId', () => {
  test('keeps only the last 4 digits', () => {
    expect(maskId('079123451219')).toBe('********1219');
  });

  test('leaves ids of 4 digits or fewer as they are', () => {
    expect(maskId('1219')).toBe('1219');
  });
});
