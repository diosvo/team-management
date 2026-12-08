import { thisYear } from '@/utils/datetime';

import {
  expectNoA11yViolations,
  mockUseQueryStates,
  renderWithUI,
  screen,
  waitFor,
} from '@/test/utilities';
import type { DateRange } from '@/types/common';

import DashboardFilters from './DashboardFilters';

const currentYear = Number(thisYear().from.slice(0, 4));
const LAST_YEAR: DateRange = {
  from: `${currentYear - 1}-01-01`,
  to: `${currentYear - 1}-12-31`,
};

// EmailReport is loaded via next/dynamic; stub it so the dialog renders
// synchronously in tests without triggering the real email-sending logic.
vi.mock('./EmailReport', () => ({
  default: ({ open }: { open: boolean }) =>
    open ? <div role="dialog" aria-label="Email Report" /> : null,
}));

describe('DashboardFilters', () => {
  const mockSetSearchParams = vi.fn();

  const setup = (overrides = {}) => {
    mockUseQueryStates({ ...thisYear(), ...overrides }, mockSetSearchParams);

    return renderWithUI(<DashboardFilters />);
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('renders the email button and the selected window', () => {
    setup();

    expect(
      screen.getByRole('button', { name: /Email Report/i }),
    ).toBeInTheDocument();
    // A window that matches a preset is announced by the preset's name.
    expect(
      screen.getByRole('button', { name: 'Time: This year' }),
    ).toBeInTheDocument();
  });

  test('opens the email dialog', async () => {
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: /Email Report/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
  });

  describe('DateRangePicker', () => {
    test('writes the picked window to the URL and resets the page', async () => {
      const { user } = setup();

      await user.click(screen.getByRole('button', { name: 'Time: This year' }));
      await user.click(
        await screen.findByRole('button', { name: 'Last year' }),
      );

      const { from, to } = LAST_YEAR;
      await waitFor(() =>
        expect(mockSetSearchParams).toHaveBeenCalledWith(
          { from, to, page: 1 },
          { shallow: false },
        ),
      );
    });
  });
});
