import { formatDate } from '@/utils/datetime';

import { MOCK_TEST_RESULT_DATE } from '@/test/mocks/periodic-testing';
import {
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import TestingFilters from './TestingFilters';

// Covered by its own tests; capture the props and render `actions` (date select)
const propsSpy = {
  filters: [] as Array<unknown>,
  values: undefined as unknown,
  defaults: undefined as unknown,
  disabled: undefined as unknown,
  onApply: (() => {}) as (values: Record<string, unknown>) => void,
};

vi.mock('@/components/filters/Filters', () => ({
  default: (props: typeof propsSpy & { actions: React.ReactNode }) => {
    Object.assign(propsSpy, props);
    return <div>{props.actions}</div>;
  },
}));

describe('TestingFilters', () => {
  const mockSetSearchParams = vi.fn();

  const setup = ({
    dates = [MOCK_TEST_RESULT_DATE],
    date = '',
    params = {},
  }: {
    dates?: Array<string>;
    date?: string;
    params?: Record<string, unknown>;
  } = {}) => {
    mockUseQueryStates(
      { page: 1, q: '', date: '', type: [], ...params },
      mockSetSearchParams,
    );

    return renderWithUI(<TestingFilters dates={dates} date={date} />);
  };

  setupTestLifecycle();

  test('renders the date select placeholder', () => {
    setup();

    expect(screen.getByText('Date')).toBeInTheDocument();
  });

  test('selects the day on screen when the URL has no date', () => {
    setup({ date: MOCK_TEST_RESULT_DATE });

    expect(screen.getByRole('combobox')).toHaveTextContent(
      formatDate(MOCK_TEST_RESULT_DATE),
    );
  });

  test('passes the committed values and defaults through to Filters', () => {
    setup({ params: { date: MOCK_TEST_RESULT_DATE } });

    expect(propsSpy.values).toMatchObject({ date: MOCK_TEST_RESULT_DATE });
    expect(propsSpy.defaults).toMatchObject({ date: '', type: [] });
  });

  test('resets to the first page when filters are applied', () => {
    setup();

    propsSpy.onApply({ type: ['Sprint 30m'] });

    expect(mockSetSearchParams).toHaveBeenCalledWith({
      type: ['Sprint 30m'],
      page: 1,
    });
  });

  test('disables the controls when there are no dates', () => {
    setup({ dates: [] });

    expect(propsSpy.disabled).toBe(true);
  });

  test('enables the controls when dates are available', () => {
    setup();

    expect(propsSpy.disabled).toBe(false);
  });

  test('writes the picked date, resets the page and clears the type filter', async () => {
    const { user } = setup({ params: { type: ['Sprint 30m'] } });

    await user.click(screen.getByRole('combobox'));
    await user.click(
      await screen.findByRole('option', {
        name: formatDate(MOCK_TEST_RESULT_DATE),
      }),
    );

    expect(mockSetSearchParams).toHaveBeenCalledWith(
      { date: MOCK_TEST_RESULT_DATE, type: [], page: 1 },
      { shallow: false },
    );
  });
});
