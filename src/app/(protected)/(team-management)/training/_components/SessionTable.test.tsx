import { head } from 'es-toolkit';

import { removeSession } from '@/actions/training-session';
import { openShare } from '@/components/schedule/ShareSchedule';
import usePermissions, {
  type PermissionsResult,
} from '@/hooks/use-permissions';
import { MOCK_TRAINING_SESSION_RESPONSE } from '@/test/mocks/training-sessions';
import {
  act,
  createPermissionsMock,
  createToasterMock,
  enumText,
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
import SessionTable from './SessionTable';
import { UpsertSession } from './UpsertSession';

vi.mock('@/components/schedule/ShareSchedule', () => ({
  openShare: vi.fn(),
}));

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

vi.mock('@/actions/training-session', () => ({
  removeSession: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

vi.mock('./UpsertSession', () => ({
  UpsertSession: { open: vi.fn(), Viewport: () => null },
}));

vi.mock('./PublishSessions', () => ({
  PublishSessions: { open: vi.fn(), Viewport: () => null },
}));

describe('SessionTable', () => {
  const mockUsePermissions = vi.mocked(usePermissions);
  const mockRemoveSession = vi.mocked(removeSession);
  const mockOpen = vi.mocked(UpsertSession.open);

  const COMPLETED_SESSION: TrainingSessionWithDetails = {
    ...head(MOCK_TRAINING_SESSION_RESPONSE.data)!,
    conflicts: [],
    suggested_venues: [],
  };

  // Give one its own location so the search can tell them apart
  const OTHER_SESSION: TrainingSessionWithDetails = {
    ...COMPLETED_SESSION,
    session_id: 'session-9',
    date: '2026-12-13',
    location: { name: 'Bien Hoa Stadium' },
  };

  const setup = ({
    sessions = [COMPLETED_SESSION, OTHER_SESSION],
    can = (_, action) => action === 'edit',
    params = {},
  }: Partial<{
    sessions: Array<TrainingSessionWithDetails>;
    can: PermissionsResult['can'];
    params: Record<string, unknown>;
  }> = {}) => {
    mockUsePermissions.mockReturnValue(createPermissionsMock({ can }));
    mockUseQueryStates({ page: 1, q: '', ...params });

    return renderWithUI(<SessionTable sessions={sessions} />);
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup({});

    await expectNoA11yViolations(container);
  });

  test('renders a row for each session', () => {
    setup();

    expect(
      screen.getByText(COMPLETED_SESSION.location!.name),
    ).toBeInTheDocument();
    expect(screen.getByText(OTHER_SESSION.location!.name)).toBeInTheDocument();
  });

  test('renders the column headers', () => {
    setup();

    [
      'Date',
      'Time',
      'Type',
      'Location',
      'Status',
      'Checks',
      'Present Rate',
    ].forEach((header) => {
      expect(screen.getByText(header)).toBeInTheDocument();
    });
  });

  test('renders the times, status and present rate of a session', () => {
    setup({ sessions: [COMPLETED_SESSION] });

    // Seconds are trimmed: 09:00:00 reads as 09:00.
    expect(screen.getByText('09:00')).toBeInTheDocument();
    expect(screen.getByText('11:00')).toBeInTheDocument();
    expect(screen.getByText('Training')).toBeInTheDocument();
    expect(
      screen.getByText(enumText('sessionStatus', COMPLETED_SESSION.status)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${COMPLETED_SESSION.analytics.present_rate}%`),
    ).toBeInTheDocument();
  });

  test('keeps the checks from viewers', () => {
    setup({ can: () => false });

    expect(screen.queryByText('Checks')).not.toBeInTheDocument();
  });

  test('shows a clear check for a session without conflicts', () => {
    setup({ sessions: [COMPLETED_SESSION] });

    expect(screen.getByText('Clear')).toBeInTheDocument();
  });

  test('shows a blocking badge that explains the conflict', async () => {
    const { user } = setup({
      sessions: [
        {
          ...COMPLETED_SESSION,
          conflicts: [
            {
              code: 'venue_clash',
              severity: 'blocking',
              values: { kind: 'session', team: 'U18', time: '09:00-11:00' },
            },
          ],
        },
      ],
    });

    await user.click(screen.getByRole('button', { name: /show why/i }));

    expect(
      await screen.findByText('Why is this conflicting?'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Venue is booked by U18 (09:00-11:00).'),
    ).toBeInTheDocument();
    expect(mockOpen).not.toHaveBeenCalled();
  });

  test('links the location out to a map', () => {
    setup({ sessions: [COMPLETED_SESSION] });

    expect(
      screen.getByRole('link', { name: COMPLETED_SESSION.location!.name }),
    ).toHaveAttribute(
      'href',
      expect.stringContaining(
        encodeURIComponent(COMPLETED_SESSION.location!.name),
      ),
    );
  });

  test('shows the empty state when there are no sessions', () => {
    setup({ sessions: [] });

    expect(screen.getByText('No training sessions found')).toBeInTheDocument();
  });

  test('renders "Unknown" when a session has no location', () => {
    const noLocationSession: TrainingSessionWithDetails = {
      ...COMPLETED_SESSION,
      session_id: 'no-loc',
      location: null,
    };
    setup({ sessions: [noLocationSession] });

    expect(screen.getByText('Unknown')).toBeInTheDocument();
  });

  test('filters the sessions by location', () => {
    setup({ params: { q: 'bien hoa' } });

    // HighlightText splits the matched substring into its own node.
    expect(screen.getByText('Bien Hoa', { exact: false })).toBeInTheDocument();
    expect(
      screen.queryByText(COMPLETED_SESSION.location!.name),
    ).not.toBeInTheDocument();
  });

  describe('row click', () => {
    const rowOf = (session: TrainingSessionWithDetails) =>
      within(screen.getByText(session.location!.name).closest('tr')!);

    test('opens the dialog in update mode', async () => {
      const { user } = setup();

      await user.click(
        rowOf(OTHER_SESSION).getByText(
          enumText('sessionStatus', OTHER_SESSION.status),
        ),
      );

      expect(mockOpen).toHaveBeenCalledWith('update-session', {
        action: 'Update',
        item: OTHER_SESSION,
      });
    });

    test('does nothing without edit permission', async () => {
      const { user } = setup({ can: () => false });

      await user.click(
        rowOf(OTHER_SESSION).getByText(
          enumText('sessionStatus', OTHER_SESSION.status),
        ),
      );

      expect(mockOpen).not.toHaveBeenCalled();
    });

    test('keeps the location link from opening the dialog', async () => {
      const { user } = setup();

      await user.click(screen.getByText(OTHER_SESSION.location!.name));

      expect(mockOpen).not.toHaveBeenCalled();
    });

    test('keeps the date link from opening the dialog', async () => {
      const { user } = setup({ sessions: [OTHER_SESSION] });
      // Prevent navigation: jsdom can't follow it
      const preventNavigation = (e: MouseEvent) => e.preventDefault();
      window.addEventListener('click', preventNavigation, true);

      await user.click(screen.getByRole('link', { name: /13\/12\/2026/ }));

      window.removeEventListener('click', preventNavigation, true);
      expect(mockOpen).not.toHaveBeenCalled();
    });
  });

  describe('selection', () => {
    const canDelete: PermissionsResult['can'] = (_, action) =>
      action === 'delete';

    test('deletes the selected sessions and reports success', async () => {
      mockRemoveSession.mockResolvedValue({
        success: true,
        message: 'Removed',
      });

      const { user } = setup({ can: canDelete });

      await user.click(
        screen.getByRole('checkbox', { name: 'Select all rows' }),
      );
      await user.click(screen.getByRole('button', { name: /delete/i }));

      await waitFor(() => {
        const ids = mockRemoveSession.mock.calls.map(([id]) => id);
        expect(ids).toEqual(
          expect.arrayContaining([
            COMPLETED_SESSION.session_id,
            OTHER_SESSION.session_id,
          ]),
        );
      });

      expect(mockToaster.update).toHaveBeenCalledWith(
        'toast-id',
        expect.objectContaining({ type: 'success' }),
      );
    });

    test('publishes the selected sessions, then clears the selection', async () => {
      const { user } = setup({ can: () => true });

      const [first] = screen.getAllByRole('checkbox', { name: 'Select row' });
      await user.click(first!);
      await user.click(screen.getByRole('button', { name: /publish/i }));

      const [, { sessions, onPublished }] = vi.mocked(PublishSessions.open).mock
        .calls[0]!;
      expect(sessions).toHaveLength(1);

      act(() => onPublished!());
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: /publish/i }),
        ).not.toBeInTheDocument(),
      );
    });

    test('warns when some deletions fail', async () => {
      mockRemoveSession
        .mockResolvedValueOnce({ success: true, message: 'Removed' })
        .mockResolvedValueOnce({ success: false, message: 'nope' });

      const { user } = setup({ can: canDelete });

      await user.click(
        screen.getByRole('checkbox', { name: 'Select all rows' }),
      );
      await user.click(screen.getByRole('button', { name: /delete/i }));

      await waitFor(() => {
        expect(mockToaster.update).toHaveBeenCalledWith(
          'toast-id',
          expect.objectContaining({ type: 'warning' }),
        );
      });
    });
  });

  test('shares an upcoming session without opening the form', async () => {
    const { user } = setup({
      sessions: [
        { ...OTHER_SESSION, date: '2099-12-24', status: 'scheduled' },
        COMPLETED_SESSION,
      ],
    });

    await user.click(screen.getByRole('button', { name: 'Share to group' }));

    expect(openShare).toHaveBeenCalledWith({
      kind: 'upcoming',
      events: [expect.objectContaining({ venue: 'Bien Hoa Stadium' })],
    });
    expect(mockOpen).not.toHaveBeenCalled();
  });
});
