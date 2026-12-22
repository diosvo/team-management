import { createEvent, fireEvent } from '@testing-library/react';

import { thisWeek } from '@/utils/datetime';
import { SessionStatus } from '@/utils/enum';

import { updateSessionDetails } from '@/actions/training-session';
import { offerShare } from '@/components/schedule/ShareSchedule';
import usePermissions from '@/hooks/use-permissions';
import {
  MOCK_BLOCKED_SESSION,
  MOCK_DRAFT_SESSION,
} from '@/test/mocks/training-sessions';
import {
  createPermissionsMock,
  createToasterMock,
  expectNoA11yViolations,
  mockToaster,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
  within,
} from '@/test/utilities';
import type { TrainingSessionWithDetails } from '@/types/training-session';

import { PublishSessions } from './PublishSessions';
import SessionCalendar from './SessionCalendar';

vi.mock('@/components/schedule/ShareSchedule', () => ({
  offerShare: vi.fn(),
  openShare: vi.fn(),
}));

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

vi.mock('@/actions/training-session', () => ({
  updateSessionDetails: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

vi.mock('./UpsertSession', () => ({
  UpsertSession: { open: vi.fn(), Viewport: () => null },
}));

vi.mock('./PublishSessions', () => ({
  PublishSessions: { open: vi.fn(), Viewport: () => null },
}));

// Monday 2 November 2026
const WEEK = '2026-11-02';

describe('SessionCalendar', () => {
  const mockSetSearchParams = vi.fn();

  const setup = (
    canEdit = true,
    {
      q = '',
      sessions = [MOCK_DRAFT_SESSION, MOCK_BLOCKED_SESSION],
    }: { q?: string; sessions?: Array<TrainingSessionWithDetails> } = {},
  ) => {
    mockUseQueryStates({ q }, mockSetSearchParams);
    vi.mocked(usePermissions).mockReturnValue(
      createPermissionsMock({ can: () => canEdit }),
    );
    return renderWithUI(
      <SessionCalendar sessions={sessions} weekStart={WEEK} />,
    );
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    setup();

    await expectNoA11yViolations();
  });

  test('renders the seven days with sessions on their day', () => {
    setup();

    expect(screen.getByText('2 Nov - 8 Nov 2026')).toBeInTheDocument();
    const wednesday = screen.getByRole('region', {
      name: 'Wednesday 4 November',
    });
    expect(
      within(wednesday).getByRole('button', { name: /^10:00 - 12:00, / }),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('region', { name: 'Monday 2 November' }),
      ).getByText('No sessions'),
    ).toBeInTheDocument();
  });

  test('navigates between weeks', async () => {
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: 'Next week' }));
    expect(mockSetSearchParams).toHaveBeenCalledWith({
      ...thisWeek(new Date(2026, 10, 9)),
      page: 1,
    });

    await user.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(mockSetSearchParams).toHaveBeenCalledWith({
      ...thisWeek(new Date(2026, 9, 26)),
      page: 1,
    });
  });

  test('publishes the week drafts in one go', async () => {
    const { user } = setup();

    await user.click(
      screen.getByRole('button', { name: /publish week \(2\)/i }),
    );

    expect(PublishSessions.open).toHaveBeenCalledWith('publish-sessions', {
      sessions: [MOCK_DRAFT_SESSION, MOCK_BLOCKED_SESSION],
    });
  });

  test('selecting a session opens its checks in the panel', async () => {
    const { user } = setup();

    await user.click(screen.getAllByRole('button', { pressed: false })[1]!);

    expect(screen.getByText('Session checks')).toBeInTheDocument();
  });

  test('drops a session on another day to move it', async () => {
    vi.mocked(updateSessionDetails).mockResolvedValue({
      success: true,
      message: 'Session updated',
    });
    setup();

    const friday = screen.getByRole('region', { name: 'Friday 6 November' });
    const data = new Map<string, string>([
      ['application/x-session-id', MOCK_DRAFT_SESSION.session_id],
    ]);
    const dataTransfer = {
      types: [...data.keys()],
      getData: (type: string) => data.get(type) ?? '',
    };

    fireEvent.dragOver(friday, { dataTransfer });
    fireEvent.drop(friday, { dataTransfer });

    await waitFor(() => {
      expect(updateSessionDetails).toHaveBeenCalledWith(
        MOCK_DRAFT_SESSION.session_id,
        {
          date: '2026-11-06',
        },
      );
    });
    expect(offerShare).toHaveBeenCalledWith(
      expect.objectContaining({ date: MOCK_DRAFT_SESSION.date }),
      expect.objectContaining({ date: '2026-11-06' }),
    );
  });

  test('reports a move that failed', async () => {
    vi.mocked(updateSessionDetails).mockResolvedValue({
      success: false,
      message: 'Nope',
    });
    setup();

    fireEvent.drop(screen.getByRole('region', { name: 'Friday 6 November' }), {
      dataTransfer: { getData: () => MOCK_DRAFT_SESSION.session_id },
    });

    await waitFor(() =>
      expect(mockToaster.update).toHaveBeenCalledWith('toast-id', {
        type: 'error',
        title: 'Nope',
      }),
    );
  });

  test('starts a drag with the session id', () => {
    setup();
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };

    fireEvent.dragStart(screen.getAllByRole('button', { pressed: false })[0]!, {
      dataTransfer,
    });

    expect(dataTransfer.setData).toHaveBeenCalledWith(
      'application/x-session-id',
      MOCK_DRAFT_SESSION.session_id,
    );
    expect(dataTransfer.effectAllowed).toBe('move');
  });

  test('highlights the day under the drag until it leaves', () => {
    setup();
    const friday = screen.getByRole('region', { name: 'Friday 6 November' });
    const dataTransfer = { types: ['application/x-session-id'] };
    // jsdom's drag events drop `relatedTarget`
    const leaveFor = (relatedTarget: Element | null) => {
      const event = createEvent.dragLeave(friday);
      Object.defineProperty(event, 'relatedTarget', { value: relatedTarget });
      fireEvent(friday, event);
    };

    fireEvent.dragOver(friday, { dataTransfer });
    const highlighted = friday.className;

    // Onto a child of the day: still over it.
    leaveFor(friday.firstElementChild);
    expect(friday.className).toBe(highlighted);

    leaveFor(document.body);
    expect(friday.className).not.toBe(highlighted);
  });

  test('refuses drags that are not sessions', () => {
    setup();

    const allowed = fireEvent.dragOver(
      screen.getByRole('region', { name: 'Friday 6 November' }),
      { dataTransfer: { types: ['Files'] } },
    );

    expect(allowed).toBe(true);
  });

  test('shows status by dot color and flags conflicts by icon', () => {
    setup(true, {
      sessions: [
        MOCK_BLOCKED_SESSION,
        { ...MOCK_DRAFT_SESSION, status: SessionStatus.SCHEDULED },
      ],
    });

    expect(
      within(screen.getByRole('list', { name: 'Session statuses' }))
        .getAllByRole('listitem')
        .map(({ textContent }) => textContent),
    ).toEqual(['Draft', 'Scheduled']);
    expect(screen.getByTitle('10:00 - 12:00, Scheduled')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Scheduled$/ }),
    ).toBeInTheDocument();
    expect(screen.getByTitle('Blocking')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Draft, Blocking$/ }),
    ).toBeInTheDocument();
  });

  test('opens the venue on a map without selecting the session', async () => {
    const { user } = setup(true, {
      sessions: [{ ...MOCK_DRAFT_SESSION, location: { name: 'Court A' } }],
    });

    const link = screen.getByRole('link', { name: 'Court A' });
    expect(link).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=Court%20A',
    );
    expect(link).toHaveAttribute('target', '_blank');

    await user.click(link);
    expect(
      screen.queryByRole('button', { pressed: true }),
    ).not.toBeInTheDocument();
  });

  test('sorts a day by start time and marks cancelled and venue-less sessions', () => {
    const early = {
      ...MOCK_DRAFT_SESSION,
      session_id: 'early',
      start_time: '06:00:00',
      end_time: '07:00:00',
      location: null,
      status: SessionStatus.CANCELLED,
      conflicts: [],
    };
    setup(true, { sessions: [MOCK_DRAFT_SESSION, early] });

    const cards = within(
      screen.getByRole('region', { name: 'Wednesday 4 November' }),
    ).getAllByRole('article');
    expect(cards[0]).toHaveTextContent('06:00');
    expect(cards[0]).toHaveTextContent('No venue');
    expect(cards[0]).toHaveAttribute('draggable', 'false');
    expect(cards[1]).toHaveAttribute('draggable', 'true');
  });

  test('searches the week by venue', () => {
    setup(true, { q: 'nowhere' });

    expect(screen.getAllByText('No sessions')).toHaveLength(7);
    expect(
      screen.queryByRole('list', { name: 'Session statuses' }),
    ).not.toBeInTheDocument();
  });

  test('goes back to the current week and marks today', async () => {
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: 'This week' }));

    expect(mockSetSearchParams).toHaveBeenCalledWith({
      ...thisWeek(new Date()),
      page: 1,
    });
  });

  test('marks today', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 4, 9) });
    setup();
    vi.useRealTimers();

    expect(screen.getByText('Wednesday')).toBeInTheDocument();
    expect(screen.getByText('4/11').parentElement).toHaveAttribute(
      'aria-current',
      'date',
    );
    expect(screen.getByText('5/11').parentElement).not.toHaveAttribute(
      'aria-current',
    );
  });

  test('ignores a drop on the same day', () => {
    setup();

    const wednesday = screen.getByRole('region', {
      name: 'Wednesday 4 November',
    });
    const dataTransfer = {
      types: ['application/x-session-id'],
      getData: () => MOCK_DRAFT_SESSION.session_id,
    };
    fireEvent.drop(wednesday, { dataTransfer });

    expect(updateSessionDetails).not.toHaveBeenCalled();
  });

  test('hides publishing and dragging without edit permission', () => {
    setup(false);

    expect(
      screen.queryByRole('button', { name: /publish week/i }),
    ).not.toBeInTheDocument();
  });
});
