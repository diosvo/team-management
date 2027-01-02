import { MOCK_MATCHES_RATE } from '@/test/mocks/analytics';
import { renderWithUI, screen } from '@/test/utilities';
import type { MatchesRateRecord } from '@/types/analytics';

import MatchesRate from './MatchesRate';

describe('MatchesRate', () => {
  const setup = (records: Array<MatchesRateRecord>) =>
    renderWithUI(<MatchesRate records={records} />);

  test('renders the title, description and matches link', () => {
    setup(MOCK_MATCHES_RATE);

    expect(screen.getByText('Matches Record')).toBeInTheDocument();
    expect(screen.getByText('League vs friendly matches')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Matches' })).toHaveAttribute(
      'href',
      '/matches',
    );
  });

  test('renders wins and losses per match type, draws only when any', () => {
    setup(MOCK_MATCHES_RATE);

    expect(screen.getByText('League')).toBeInTheDocument();
    expect(screen.getByText('9 wins')).toBeInTheDocument();
    expect(screen.getByText('6 losses')).toBeInTheDocument();
    expect(screen.queryByText('0 draws')).not.toBeInTheDocument();

    expect(screen.getByText('Friendly')).toBeInTheDocument();
    expect(screen.getByText('1 win')).toBeInTheDocument();
    expect(screen.getByText('2 draws')).toBeInTheDocument();
    expect(screen.getByText('0 losses')).toBeInTheDocument();
  });

  test('draws an empty bar for a type without matches', () => {
    setup([
      { outcome: 'win', league: 3, friendly: 0 },
      { outcome: 'draw', league: 0, friendly: 0 },
      { outcome: 'lose', league: 1, friendly: 0 },
    ]);

    expect(screen.getByText('0 wins')).toBeInTheDocument();
  });

  test('treats missing outcomes as zero', () => {
    setup([{ outcome: 'win', league: 2, friendly: 0 }]);

    expect(screen.getByText('2 wins')).toBeInTheDocument();
    expect(screen.getAllByText('0 losses')).toHaveLength(2);
  });

  test('renders the empty state without any match', () => {
    setup([{ outcome: 'win', league: 0, friendly: 0 }]);

    expect(screen.getByText('No matches records')).toBeInTheDocument();
  });
});
