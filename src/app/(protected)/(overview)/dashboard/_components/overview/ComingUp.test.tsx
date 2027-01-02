import { format } from 'date-fns';

import {
  MOCK_FRIENDLY_EVENT,
  MOCK_SESSION_EVENT,
} from '@/test/mocks/analytics';
import { MOCK_LEAGUE } from '@/test/mocks/league';
import { MOCK_LOCATION } from '@/test/mocks/location';
import { MOCK_AWAY_TEAM } from '@/test/mocks/team';
import { renderWithUI, screen } from '@/test/utilities';
import type { UpcomingEvent } from '@/types/analytics';

import ComingUp from './ComingUp';

describe('ComingUp', () => {
  const setup = (events: Array<UpcomingEvent>) =>
    renderWithUI(<ComingUp events={events} />);

  test('renders the title and the full schedule link', () => {
    setup([]);

    expect(screen.getByText('Coming Up')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Full Schedule' })).toHaveAttribute(
      'href',
      '/training',
    );
  });

  test('drops the seconds from database times', () => {
    setup([{ ...MOCK_SESSION_EVENT, time: '20:00:00', end_time: '21:30:00' }]);

    expect(screen.getAllByText(/20:00 → 21:30/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/20:00:00/)).not.toBeInTheDocument();
  });

  test('renders the empty state when nothing is scheduled', () => {
    setup([]);

    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });

  test('renders a session with its type, day, time range and place', () => {
    setup([MOCK_SESSION_EVENT]);

    expect(screen.getByText('Training')).toBeInTheDocument();
    expect(screen.getByText('Dec 3')).toBeInTheDocument();
    expect(screen.getByText('Thu, 20:00 → 21:30')).toBeInTheDocument();
    expect(screen.getByText(MOCK_LOCATION.name)).toBeInTheDocument();
  });

  test('renders a match with its opponent and league or friendly label', () => {
    setup([
      MOCK_FRIENDLY_EVENT,
      { ...MOCK_FRIENDLY_EVENT, id: 'match-2', league: MOCK_LEAGUE.name },
    ]);

    expect(screen.getByText('Friendly')).toBeInTheDocument();
    expect(screen.getByText(MOCK_LEAGUE.name)).toBeInTheDocument();
    const opponents = screen.getAllByText(MOCK_AWAY_TEAM.name);
    expect(opponents).toHaveLength(2);
    for (const opponent of opponents) {
      expect(opponent.parentElement).toHaveTextContent(
        `vs ${MOCK_AWAY_TEAM.name}`,
      );
    }
    expect(screen.getAllByText('Sun, 08:00')).toHaveLength(2);
  });

  test('flags an event happening today', () => {
    const today = format(new Date(), 'yyyy-MM-dd');
    setup([{ ...MOCK_SESSION_EVENT, date: today }, MOCK_FRIENDLY_EVENT]);

    expect(screen.getAllByText('Today')).toHaveLength(1);
  });

  test('shows the player absence and its reason', () => {
    setup([
      { ...MOCK_SESSION_EVENT, absence: { reason: 'Work trip' } },
      { ...MOCK_SESSION_EVENT, id: 'session-2', absence: { reason: null } },
    ]);

    expect(screen.getAllByText('Absent')).toHaveLength(2);
    expect(screen.getByText('Work trip')).toBeInTheDocument();
  });

  test('keeps the place last, below the absence', () => {
    setup([{ ...MOCK_SESSION_EVENT, absence: { reason: 'Work trip' } }]);

    expect(
      screen
        .getByText('Work trip')
        .compareDocumentPosition(screen.getByText(MOCK_LOCATION.name)),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
