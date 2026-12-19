import { markWords, toText } from './word-diff';

describe('toText', () => {
  test('is empty for no value', () => {
    expect(toText(null)).toBe('');
    expect(toText(undefined)).toBe('');
  });

  test('writes other values as JSON', () => {
    expect(toText(2)).toBe('2');
    expect(toText(['a'])).toBe('["a"]');
  });

  test('drops HTML tags, keeping blocks apart and entities decoded', () => {
    expect(
      toText('<p>Be&nbsp;on time</p><ul><li>Tom &amp; Jerry</li></ul>'),
    ).toBe('Be on time Tom & Jerry');
  });

  test('keeps plain text, with its spaces collapsed', () => {
    expect(toText('  Court   A ')).toBe('Court A');
  });
});

describe('markWords', () => {
  test('flags the words the other text lacks, keeping the spaces', () => {
    expect(markWords('Be on time', 'Be early')).toEqual([
      { text: 'Be', changed: false },
      { text: ' ', changed: false },
      { text: 'on', changed: true },
      { text: ' ', changed: false },
      { text: 'time', changed: true },
    ]);
  });

  test('flags nothing when every word is in the other text', () => {
    expect(
      markWords('time on', 'on time').every(({ changed }) => !changed),
    ).toBe(true);
  });
});
