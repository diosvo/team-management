import { addDays, format } from 'date-fns';

import { MOCK_UPCOMING_MATCH } from '@/test/mocks/analytics';
import { MOCK_LEAGUE } from '@/test/mocks/league';
import { MOCK_LOCATION } from '@/test/mocks/location';
import { MOCK_AWAY_TEAM } from '@/test/mocks/team';
import { renderWithUI, screen } from '@/test/utilities';
import type { UpcomingMatch } from '@/types/analytics';

import NextMatch from './NextMatch';

describe('NextMatch', () => {
  // Local calendar days
  const day = (offset: number) =>
    format(addDays(new Date(), offset), 'yyyy-MM-dd');

  const setup = (match: Nullable<UpcomingMatch>) =>
    renderWithUI(<NextMatch match={match} />);

  test('renders the title and the matches link', () => {
    setup(null);

    expect(screen.getByText('Next Match')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View Matches' })).toHaveAttribute(
      'href',
      '/matches',
    );
  });

  test('renders the empty state when no match is scheduled', () => {
    setup(null);

    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });

  test('renders the calendar tile and the match details', () => {
    setup(MOCK_UPCOMING_MATCH);

    expect(
      screen.getByRole('img', { name: 'Saturday, December 12' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Sat')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Dec')).toBeInTheDocument();

    expect(screen.getByText(MOCK_LEAGUE.name)).toBeInTheDocument();
    expect(screen.getByText(`vs ${MOCK_AWAY_TEAM.name}`)).toBeInTheDocument();
    expect(screen.getByText('Saturday, Dec 12, 04:00 PM')).toBeInTheDocument();
    expect(screen.getByText(MOCK_LOCATION.name)).toBeInTheDocument();
  });

  test('labels a friendly and an unknown opponent', () => {
    setup({ ...MOCK_UPCOMING_MATCH, league: null, away_team: null });

    expect(screen.getByText('Friendly')).toBeInTheDocument();
    expect(screen.getByText('vs Unknown team')).toBeInTheDocument();
  });

  test.each([
    { offset: 0, text: 'Today' },
    { offset: 1, text: 'Tomorrow' },
    { offset: 10, text: 'In 10 days' },
  ])('counts down to the match: $text', ({ offset, text }) => {
    setup({ ...MOCK_UPCOMING_MATCH, date: day(offset) });

    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
