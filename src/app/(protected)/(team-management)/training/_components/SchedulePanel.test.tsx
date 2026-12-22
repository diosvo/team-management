import { SessionStatus } from '@/utils/enum';

import { updateSessionDetails } from '@/actions/training-session';
import { offerShare, openShare } from '@/components/schedule/ShareSchedule';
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
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';
import type { TrainingSessionWithDetails } from '@/types/training-session';

import { PublishSessions } from './PublishSessions';
import SchedulePanel from './SchedulePanel';
import { UpsertSession } from './UpsertSession';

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
  UpsertSession: { open: vi.fn() },
}));

vi.mock('./PublishSessions', () => ({
  PublishSessions: { open: vi.fn() },
}));

describe('SchedulePanel', () => {
  const mockPatch = vi.mocked(updateSessionDetails);
  const onSelect = vi.fn();
  const SESSIONS = [MOCK_DRAFT_SESSION, MOCK_BLOCKED_SESSION];

  const setup = ({
    selected,
    canEdit = true,
    sessions = SESSIONS,
  }: {
    selected?: TrainingSessionWithDetails;
    canEdit?: boolean;
    sessions?: Array<TrainingSessionWithDetails>;
  } = {}) => {
    vi.mocked(usePermissions).mockReturnValue(
      createPermissionsMock({ can: () => canEdit }),
    );
    return renderWithUI(
      <SchedulePanel
        sessions={sessions}
        selected={selected}
        onSelect={onSelect}
      />,
    );
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    setup({ selected: MOCK_BLOCKED_SESSION });

    await expectNoA11yViolations();
  });

  describe('week summary', () => {
    test('counts and lists the sessions that need attention', async () => {
      const { user } = setup();

      expect(screen.getByText('1 blocking')).toBeInTheDocument();
      expect(screen.queryByText(/warning/)).not.toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: /venue is booked by u18/i }),
      );
      expect(onSelect).toHaveBeenCalledWith(MOCK_BLOCKED_SESSION.session_id);
    });

    test('lists the flagged sessions in date order', () => {
      const warning: TrainingSessionWithDetails = {
        ...MOCK_DRAFT_SESSION,
        session_id: 'earlier',
        date: '2026-11-03',
        conflicts: [{ code: 'no_venue', severity: 'warning' }],
      };
      setup({ sessions: [MOCK_BLOCKED_SESSION, warning] });

      const [first, second] = screen.getAllByRole('button');
      expect(first).toHaveTextContent('Tuesday');
      expect(second).toHaveTextContent('Thursday');
      expect(screen.getByText('1 warning')).toBeInTheDocument();
    });

    test('keeps planning checks from viewers', () => {
      setup({ canEdit: false });

      expect(screen.queryByText('1 blocking')).not.toBeInTheDocument();
      expect(screen.getByText('2 sessions this week.')).toBeInTheDocument();
    });

    test('says so when the week is clear', () => {
      setup({ sessions: [MOCK_DRAFT_SESSION] });

      expect(screen.getByText('No conflicts this week.')).toBeInTheDocument();
    });
  });

  describe('selected session', () => {
    test('explains why it is conflicting', () => {
      setup({ selected: MOCK_BLOCKED_SESSION });

      expect(screen.getByText('Why is this conflicting?')).toBeInTheDocument();
      expect(
        screen.getByText('Venue is booked by U18 (10:00-12:00).'),
      ).toBeInTheDocument();
    });

    test('shows the status as a dot, the time range and the venue map', () => {
      setup({
        selected: { ...MOCK_DRAFT_SESSION, location: { name: 'Court A' } },
      });

      expect(screen.getByRole('img', { name: 'Draft' })).toBeInTheDocument();
      expect(screen.queryByText(/Draft$/)).not.toBeInTheDocument();
      expect(screen.getByText('10:00').parentElement).toHaveTextContent(
        '10:00→12:00·Court A',
      );
      expect(screen.getByRole('link', { name: 'Court A' })).toHaveAttribute(
        'href',
        'https://www.google.com/maps/search/?api=1&query=Court%20A',
      );
    });

    test('swaps in a suggested venue', async () => {
      mockPatch.mockResolvedValue({
        success: true,
        message: 'Session updated',
      });
      const { user } = setup({ selected: MOCK_BLOCKED_SESSION });

      await user.click(screen.getByRole('button', { name: 'Use Court B' }));

      await waitFor(() => {
        expect(mockPatch).toHaveBeenCalledWith(
          MOCK_BLOCKED_SESSION.session_id,
          {
            location_id: MOCK_BLOCKED_SESSION.suggested_venues[0]!.location_id,
          },
        );
      });
      expect(offerShare).toHaveBeenCalledWith(
        expect.objectContaining({ venue: MOCK_BLOCKED_SESSION.location!.name }),
        expect.objectContaining({
          venue: 'Court B',
          status: SessionStatus.DRAFT,
        }),
      );
    });

    test('offers publish anyway for a blocked draft', async () => {
      const { user } = setup({ selected: MOCK_BLOCKED_SESSION });

      await user.click(screen.getByRole('button', { name: /publish anyway/i }));

      expect(PublishSessions.open).toHaveBeenCalledWith('publish-sessions', {
        sessions: [MOCK_BLOCKED_SESSION],
      });
    });

    test('opens the full form to move or edit', async () => {
      const { user } = setup({ selected: MOCK_DRAFT_SESSION });

      await user.click(screen.getByRole('button', { name: /move or edit/i }));

      expect(UpsertSession.open).toHaveBeenCalledWith('update-session', {
        action: 'Update',
        item: MOCK_DRAFT_SESSION,
      });
    });

    test('cancels the session', async () => {
      mockPatch.mockResolvedValue({
        success: true,
        message: 'Session updated',
      });
      const { user } = setup({ selected: MOCK_DRAFT_SESSION });

      await user.click(screen.getByRole('button', { name: /cancel session/i }));

      await waitFor(() => {
        expect(mockPatch).toHaveBeenCalledWith(MOCK_DRAFT_SESSION.session_id, {
          status: SessionStatus.CANCELLED,
        });
      });
      expect(offerShare).toHaveBeenCalledWith(
        expect.objectContaining({ status: SessionStatus.DRAFT }),
        expect.objectContaining({ status: SessionStatus.CANCELLED }),
      );
    });

    test('offers a message for an upcoming session', async () => {
      const { user } = setup({
        selected: {
          ...MOCK_DRAFT_SESSION,
          date: '2099-12-24',
          status: SessionStatus.SCHEDULED,
        },
      });

      await user.click(screen.getByRole('button', { name: 'Share to group' }));

      expect(openShare).toHaveBeenCalledWith({
        kind: 'upcoming',
        events: [expect.objectContaining({ date: '2099-12-24' })],
      });
    });

    test('is read-only without edit permission', () => {
      setup({ selected: MOCK_BLOCKED_SESSION, canEdit: false });

      expect(
        screen.queryByRole('button', { name: /use court b/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /publish/i }),
      ).not.toBeInTheDocument();
    });

    test('passes a clean session, with its notes and override reason', () => {
      setup({
        selected: {
          ...MOCK_DRAFT_SESSION,
          status: SessionStatus.SCHEDULED,
          conflicts: [],
          location: null,
          notes: 'Closeouts',
          override_reason: 'Shared court',
        },
      });

      expect(screen.getByText('All checks pass.')).toBeInTheDocument();
      expect(screen.getByText('Closeouts')).toBeInTheDocument();
      expect(
        screen.getByText('Published with override: Shared court'),
      ).toBeInTheDocument();
      expect(screen.getByText(/No venue/)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /publish/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /cancel session/i }),
      ).toBeInTheDocument();
    });

    test('publishes a clean draft without the override wording', () => {
      setup({ selected: MOCK_DRAFT_SESSION });

      expect(
        screen.getByRole('button', { name: 'Publish' }),
      ).toBeInTheDocument();
    });

    test('offers no publish or cancel once completed', () => {
      setup({
        selected: {
          ...MOCK_DRAFT_SESSION,
          status: SessionStatus.COMPLETED,
          conflicts: [],
        },
      });

      expect(
        screen.queryByRole('button', { name: /publish|cancel/i }),
      ).not.toBeInTheDocument();
    });

    test('reports a change that failed', async () => {
      mockPatch.mockResolvedValue({ success: false, message: 'Nope' });
      const { user } = setup({ selected: MOCK_DRAFT_SESSION });

      await user.click(screen.getByRole('button', { name: /cancel session/i }));

      await waitFor(() =>
        expect(mockToaster.update).toHaveBeenCalledWith('toast-id', {
          type: 'error',
          title: 'Nope',
        }),
      );
    });

    test('shows viewers the details without the checks', () => {
      setup({ selected: MOCK_BLOCKED_SESSION, canEdit: false });

      expect(screen.getByText('Session details')).toBeInTheDocument();
      expect(
        screen.queryByText('Why is this conflicting?'),
      ).not.toBeInTheDocument();
    });

    test('goes back to the week summary', async () => {
      const { user } = setup({ selected: MOCK_DRAFT_SESSION });

      await user.click(screen.getByRole('button', { name: 'Back' }));

      expect(onSelect).toHaveBeenCalledWith(null);
    });
  });
});
