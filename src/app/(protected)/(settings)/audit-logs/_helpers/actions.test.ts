import { MOCK_ACTION_LABELS } from '@/test/mocks/audit';

import { actionOptions, describeAction, splitAction } from './actions';

describe('splitAction', () => {
  test('splits the prefix from the verb', () => {
    expect(splitAction('report_schedule.toggle')).toEqual([
      'report_schedule',
      'toggle',
    ]);
  });

  test('keeps an action with no verb whole', () => {
    expect(splitAction('legacy')).toEqual(['legacy', '']);
  });
});

describe('describeAction', () => {
  test('names a part of the page before its verb', () => {
    expect(
      describeAction('report_schedule.toggle', MOCK_ACTION_LABELS),
    ).toEqual({ page: '[reports]', label: '<report_schedule>: TOGGLE' });
  });

  test('names the verb alone for the page itself', () => {
    expect(describeAction('matches.delete', MOCK_ACTION_LABELS)).toEqual({
      page: '[matches]',
      label: 'DELETE',
    });
  });

  test('joins every permission a denied attempt needed', () => {
    expect(describeAction('matches.edit+delete', MOCK_ACTION_LABELS)).toEqual({
      page: '[matches]',
      label: 'EDIT + DELETE',
    });
  });

  test('makes an unlisted prefix its own page', () => {
    expect(
      describeAction('periodic-testing.create', MOCK_ACTION_LABELS).page,
    ).toBe('[periodic-testing]');
  });

  test('names an action with no verb after its page', () => {
    expect(describeAction('legacy', MOCK_ACTION_LABELS)).toEqual({
      page: '[legacy]',
      label: '[legacy]',
    });
  });
});

describe('actionOptions', () => {
  test('puts each action under its page, once', () => {
    expect(
      actionOptions(
        ['reports.run', 'report_schedule.toggle', 'reports.run'],
        MOCK_ACTION_LABELS,
      ),
    ).toEqual([
      {
        value: 'report_schedule.toggle',
        label: '<report_schedule>: TOGGLE',
        group: '[reports]',
      },
      { value: 'reports.run', label: 'RUN', group: '[reports]' },
    ]);
  });

  test('gives a page with a single action its heading too', () => {
    expect(actionOptions(['matches.delete'], MOCK_ACTION_LABELS)).toEqual([
      { value: 'matches.delete', label: 'DELETE', group: '[matches]' },
    ]);
  });

  test('orders by page, then by label', () => {
    expect(
      actionOptions(
        ['team-rule.edit', 'accounts.delete', 'accounts.create'],
        MOCK_ACTION_LABELS,
      ).map(({ value }) => value),
    ).toEqual(['accounts.create', 'accounts.delete', 'team-rule.edit']);
  });
});
