import {
  MOCK_ACTIVE_OPTION,
  MOCK_GROUPED_OPTIONS,
  MOCK_INACTIVE_OPTION,
  MOCK_STATUS_OPTIONS,
} from '@/test/mocks/filters';
import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitForStable,
} from '@/test/utilities';

import CheckboxGroupFilter from './CheckboxGroupFilter';

const FOUR_OPTIONS = [
  { label: 'On Time', value: 'on_time' },
  { label: 'Late', value: 'late' },
  { label: 'Absent', value: 'absent' },
  { label: 'Excused', value: 'excused' },
];

describe('CheckboxGroupFilter', () => {
  const onChange = vi.fn();

  // Settle CheckboxRoot's mount sync inside act()
  const setup = async (
    overrides: Partial<React.ComponentProps<typeof CheckboxGroupFilter>> = {},
  ) => {
    const result = renderWithUI(
      <CheckboxGroupFilter
        label="Status"
        value={[]}
        options={MOCK_STATUS_OPTIONS}
        onChange={onChange}
        {...overrides}
      />,
    );

    await waitForStable();

    return result;
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = await setup();

    await expectNoA11yViolations(container);
  });

  test('renders the group label', async () => {
    await setup();

    expect(screen.getByText('Status')).toBeInTheDocument();
  });

  test('renders a checkbox for each option', async () => {
    await setup();

    expect(
      screen.getByRole('checkbox', { name: MOCK_ACTIVE_OPTION.label }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: MOCK_INACTIVE_OPTION.label }),
    ).toBeInTheDocument();
  });

  describe('clear button', () => {
    test('is hidden when no values are selected', async () => {
      await setup({ value: [] });

      // Inside <legend>, so not in jsdom's ARIA tree: query by text
      expect(screen.getByText('clear')).not.toBeVisible();
    });

    test('is visible when at least one value is selected', async () => {
      await setup({ value: [MOCK_ACTIVE_OPTION.value] });

      expect(screen.getByText('clear')).toBeVisible();
    });

    test('calls onChange with an empty array when clicked', async () => {
      const { user } = await setup({ value: [MOCK_ACTIVE_OPTION.value] });

      await user.click(screen.getByText('clear'));

      expect(onChange).toHaveBeenCalledWith([]);
    });
  });

  describe('checkbox interaction', () => {
    test('pre-checks the checkboxes that match the current value', async () => {
      await setup({ value: [MOCK_ACTIVE_OPTION.value] });

      expect(
        screen.getByRole('checkbox', { name: MOCK_ACTIVE_OPTION.label }),
      ).toBeChecked();
      expect(
        screen.getByRole('checkbox', { name: MOCK_INACTIVE_OPTION.label }),
      ).not.toBeChecked();
    });

    test('calls onChange when a checkbox is checked', async () => {
      const { user } = await setup({ value: [] });

      await user.click(
        screen.getByRole('checkbox', { name: MOCK_ACTIVE_OPTION.label }),
      );

      expect(onChange).toHaveBeenCalledWith([MOCK_ACTIVE_OPTION.value]);
    });

    test('calls onChange with remaining values when a checked box is unchecked', async () => {
      const { user } = await setup({
        value: [MOCK_ACTIVE_OPTION.value, MOCK_INACTIVE_OPTION.value],
      });

      await user.click(
        screen.getByRole('checkbox', { name: MOCK_ACTIVE_OPTION.label }),
      );

      expect(onChange).toHaveBeenCalledWith([MOCK_INACTIVE_OPTION.value]);
    });
  });

  describe('layout', () => {
    const verifyOptionsRendered = (options: Array<{ label: string }>) => {
      options.forEach(({ label: name }) => {
        expect(screen.getByRole('checkbox', { name })).toBeInTheDocument();
      });
    };

    test('renders all options when 3 or fewer are provided (horizontal layout)', async () => {
      await setup({ options: MOCK_STATUS_OPTIONS });

      verifyOptionsRendered(MOCK_STATUS_OPTIONS);
    });

    test('renders all options when more than 3 are provided (vertical layout)', async () => {
      await setup({ options: FOUR_OPTIONS });

      verifyOptionsRendered(FOUR_OPTIONS);
    });
  });

  describe('chips', () => {
    test('should be accessible', async () => {
      const { container } = await setup({ chips: true });

      await expectNoA11yViolations(container);
    });

    test('picks and unpicks like checkboxes', async () => {
      const { user } = await setup({
        chips: true,
        value: [MOCK_ACTIVE_OPTION.value],
      });
      const chip = ({ label: name }: { label: string }) =>
        screen.getByRole('checkbox', { name });
      expect(chip(MOCK_ACTIVE_OPTION)).toBeChecked();

      await user.click(chip(MOCK_ACTIVE_OPTION));
      expect(onChange).toHaveBeenLastCalledWith([]);

      await user.click(chip(MOCK_INACTIVE_OPTION));
      expect(onChange).toHaveBeenLastCalledWith([
        MOCK_ACTIVE_OPTION.value,
        MOCK_INACTIVE_OPTION.value,
      ]);
    });
  });

  describe('grouped options', () => {
    const heading = () => screen.getByRole('checkbox', { name: 'Accounts' });
    const expander = () => screen.getByRole('button', { name: /^Accounts/ });

    test('should be accessible', async () => {
      const { container } = await setup({ options: MOCK_GROUPED_OPTIONS });

      await expectNoA11yViolations(container);
    });

    test('shows one row per group, with its options collapsed', async () => {
      const { user } = await setup({ options: MOCK_GROUPED_OPTIONS });

      expect(heading()).toBeInTheDocument();
      expect(
        screen.getByRole('checkbox', { name: 'Matches: Remove' }),
      ).toBeInTheDocument();
      expect(expander()).toHaveAttribute('aria-expanded', 'false');

      await user.click(expander());

      expect(expander()).toHaveAttribute('aria-expanded', 'true');
      expect(
        screen.getByRole('checkbox', { name: 'Create' }),
      ).toBeInTheDocument();
    });

    test('puts a group and its only option on one row', async () => {
      const { user } = await setup({
        options: [{ label: 'Edit', value: 'rule.edit', group: 'Team Rule' }],
      });

      await user.click(
        screen.getByRole('checkbox', { name: 'Team Rule · Edit' }),
      );

      expect(onChange).toHaveBeenCalledWith(['rule.edit']);
      expect(
        screen.queryByRole('button', { name: /team rule/i }),
      ).not.toBeInTheDocument();
    });

    test('opens a group with a selection, and says how many are picked', async () => {
      await setup({ options: MOCK_GROUPED_OPTIONS, value: ['account.create'] });

      expect(expander()).toHaveAttribute('aria-expanded', 'true');
      expect(expander()).toHaveTextContent('1 of 2');
    });

    test('ticks the heading when all its options are picked', async () => {
      await setup({
        options: MOCK_GROUPED_OPTIONS,
        value: ['account.create', 'account.remove'],
      });

      expect(heading()).toBeChecked();
    });

    test('half-ticks the heading when only some options are picked', async () => {
      await setup({ options: MOCK_GROUPED_OPTIONS, value: ['account.create'] });

      expect(heading().closest('label')).toHaveAttribute(
        'data-state',
        'indeterminate',
      );
    });

    test('the heading picks every option under it', async () => {
      const { user } = await setup({
        options: MOCK_GROUPED_OPTIONS,
        value: ['match.remove', 'account.create'],
      });

      await user.click(heading());

      expect(onChange).toHaveBeenCalledWith([
        'match.remove',
        'account.create',
        'account.remove',
      ]);
    });

    test('the heading clears its options once all are picked', async () => {
      const { user } = await setup({
        options: MOCK_GROUPED_OPTIONS,
        value: ['account.create', 'account.remove', 'match.remove'],
      });

      await user.click(heading());

      expect(onChange).toHaveBeenCalledWith(['match.remove']);
    });

    test('toggles a single option', async () => {
      const { user } = await setup({
        options: MOCK_GROUPED_OPTIONS,
        value: ['match.remove'],
      });

      await user.click(expander());
      await user.click(screen.getByRole('checkbox', { name: 'Create' }));
      expect(onChange).toHaveBeenLastCalledWith([
        'match.remove',
        'account.create',
      ]);

      await user.click(
        screen.getByRole('checkbox', { name: 'Matches: Remove' }),
      );
      expect(onChange).toHaveBeenLastCalledWith([]);
    });
  });
});
