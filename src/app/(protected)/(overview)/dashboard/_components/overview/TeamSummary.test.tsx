import { MOCK_OVERVIEW_STATS } from '@/test/mocks/analytics';
import { renderWithUI, screen } from '@/test/utilities';
import type { OverviewStats } from '@/types/analytics';

import TeamSummary from './TeamSummary';

describe('TeamSummary', () => {
  const setup = (stats?: Partial<OverviewStats>) =>
    renderWithUI(<TeamSummary stats={{ ...MOCK_OVERVIEW_STATS, ...stats }} />);

  test('labels the card for assistive tech', () => {
    setup();

    expect(screen.getByLabelText('Team Summary')).toBeInTheDocument();
  });

  test('renders the four team stats', () => {
    setup();

    expect(screen.getByText('Active Players')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('1 on leave')).toBeInTheDocument();

    expect(screen.getByText('Next Game')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('days left')).toBeInTheDocument();

    expect(screen.getByText('Win Rate')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('this year')).toBeInTheDocument();

    expect(screen.getByText('Achievements')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('champions, MVP, ...')).toBeInTheDocument();
  });

  test('hides the leave note when nobody is on leave', () => {
    setup({ on_leave: 0 });

    expect(screen.queryByText(/on leave/)).not.toBeInTheDocument();
  });

  test('shows a dash when no game is scheduled', () => {
    setup({ next_game: null });

    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText('days left')).not.toBeInTheDocument();
  });

  test('says today on match day', () => {
    setup({ next_game: 0 });

    expect(screen.getByText('today')).toBeInTheDocument();
  });

  test('still renders low win rates and no achievements', () => {
    setup({ win_rate: 40, achievements: 0 });

    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });
});
