import { compareScore, toScore } from './score';

describe('toScore', () => {
  test.each([
    ['3.2', '3.2'],
    ['3,2', '3.2'],
    ['200.000', '200'],
    ['11,70', '11.7'],
    ['.5', '0.5'],
    ['12.', '12'],
    ['1.23456', '1.235'],
    [' 7 ', '7'],
    ['0', '0'],
    ['', ''],
  ])('reads %j as %j', (value, expected) => {
    expect(toScore(value)).toBe(expected);
  });

  test.each(['abc', '-1', '1.2.3', '1.234,5', '1e3', '.'])(
    'rejects %j',
    (value) => {
      expect(toScore(value)).toBeNull();
    },
  );
});

describe('compareScore', () => {
  test.each([
    [undefined, undefined, 'unchanged', ''],
    ['3.2', undefined, 'unchanged', '3.2'],
    ['3.2', '3,20', 'unchanged', '3.2'],
    [undefined, '', 'unchanged', ''],
    [undefined, '0', 'created', '0'],
    ['3.2', '3.1', 'updated', '3.1'],
    ['3.2', '', 'kept', ''],
    ['3.2', 'x', 'invalid', ''],
  ])('saved %j, typed %j is %s', (saved, draft, status, score) => {
    expect(compareScore(saved, draft)).toEqual({ status, score });
  });
});
