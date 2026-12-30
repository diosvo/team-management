import { MOCK_GROUPED_OPTIONS } from '@/test/mocks/filters';
import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import AppliedFilters from './AppliedFilters';

describe('AppliedFilters', () => {
  const onChange = vi.fn();
  const onReset = vi.fn();

  const setup = (value: Array<string>) =>
    renderWithUI(
      <AppliedFilters
        filters={[{ key: 'action', options: MOCK_GROUPED_OPTIONS, value }]}
        onChange={onChange}
        onReset={onReset}
      />,
    );

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup(['account.create']);

    await expectNoA11yViolations(container);
  });

  test('shows nothing when no filter is applied', () => {
    setup([]);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('names each option with its group', () => {
    setup(['account.create', 'match.remove']);

    ['Accounts · Create', 'Matches: Remove'].forEach((label) =>
      expect(
        screen.getByRole('button', { name: `Remove filter: ${label}` }),
      ).toBeInTheDocument(),
    );
  });

  test('joins a group picked in full into one chip', async () => {
    const { user } = setup([
      'account.create',
      'account.remove',
      'match.remove',
    ]);

    await user.click(
      screen.getByRole('button', { name: 'Remove filter: Accounts' }),
    );

    expect(onChange).toHaveBeenCalledWith('action', ['match.remove']);
  });
});
