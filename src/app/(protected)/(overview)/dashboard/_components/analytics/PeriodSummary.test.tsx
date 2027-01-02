import { MOCK_PERIOD_SUMMARY } from '@/test/mocks/analytics';
import { renderWithUI, screen } from '@/test/utilities';
import type { PeriodSummary as Summary } from '@/types/analytics';

import PeriodSummary from './PeriodSummary';

describe('PeriodSummary', () => {
  const setup = (summary: Summary) =>
    renderWithUI(<PeriodSummary summary={summary} />);

  test('renders both rates with their change against the previous period', () => {
    setup(MOCK_PERIOD_SUMMARY);

    expect(screen.getByLabelText('Period Summary')).toBeInTheDocument();
    expect(screen.getByText('Absence Rate')).toBeInTheDocument();
    expect(screen.getByText('19%')).toBeInTheDocument();
    expect(screen.getByText('3%')).toBeInTheDocument();
    expect(screen.getByText('vs 22% previous period')).toBeInTheDocument();

    expect(screen.getByText('Win Rate')).toBeInTheDocument();
    expect(screen.getByText('62%')).toBeInTheDocument();
    expect(screen.getByText('7%')).toBeInTheDocument();
    expect(screen.getByText('vs 55% previous period')).toBeInTheDocument();
  });

  test('shows rises and drops alike', () => {
    setup({
      absence_rate: { current: 25, previous: 20 },
      win_rate: { current: 40, previous: 50 },
    });

    expect(screen.getByText('5%')).toBeInTheDocument();
    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.getByText('vs 20% previous period')).toBeInTheDocument();
    expect(screen.getByText('vs 50% previous period')).toBeInTheDocument();
  });

  test.each([
    { trend: 'rise', current: 60, absence: 'red', win: 'green' },
    { trend: 'drop', current: 40, absence: 'green', win: 'red' },
  ])(
    'colors a $trend by what is good for each rate',
    ({ current, absence, win }) => {
      setup({
        absence_rate: { current, previous: 50 },
        win_rate: { current, previous: 50 },
      });

      const [absenceBadge, winBadge] = screen.getAllByText('10%');
      expect(absenceBadge).toHaveStyle({
        '--chakra-colors-color-palette-fg': `var(--chakra-colors-${absence}-fg)`,
      });
      expect(winBadge).toHaveStyle({
        '--chakra-colors-color-palette-fg': `var(--chakra-colors-${win}-fg)`,
      });
    },
  );

  test('hides the change badge when the rate did not move', () => {
    setup({
      absence_rate: { current: 20, previous: 20 },
      win_rate: { current: 50, previous: 50 },
    });

    expect(screen.getByText('vs 20% previous period')).toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
  });

  test('shows a dash without a comparison when there is no data', () => {
    setup({
      absence_rate: { current: null, previous: 20 },
      win_rate: { current: 50, previous: null },
    });

    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.queryByText(/previous period/)).not.toBeInTheDocument();
  });
});
