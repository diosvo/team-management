import { publishSessions } from '@/actions/training-session';
import { openShare } from '@/components/schedule/ShareSchedule';
import {
  MOCK_BLOCKED_SESSION,
  MOCK_DRAFT_SESSION,
  MOCK_TRAINING_SESSION_RESPONSE,
} from '@/test/mocks/training-sessions';
import {
  act,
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

vi.mock('@/components/schedule/ShareSchedule', () => ({
  openShare: vi.fn(),
}));

vi.mock('@/actions/training-session', () => ({
  publishSessions: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

describe('PublishSessions', () => {
  const mockPublish = vi.mocked(publishSessions);

  const open = async (
    sessions: Array<TrainingSessionWithDetails>,
    onPublished = vi.fn(),
  ) => {
    const view = renderWithUI(<PublishSessions.Viewport />);
    await act(async () => {
      PublishSessions.open('publish-sessions', { sessions, onPublished });
    });
    return { ...view, onPublished };
  };

  setupTestLifecycle();

  afterEach(() => {
    act(() => {
      PublishSessions.removeAll();
    });
  });

  test('should be accessible', async () => {
    await open([MOCK_DRAFT_SESSION]);

    await expectNoA11yViolations();
  });

  test('publishes clean drafts without asking for a reason', async () => {
    mockPublish.mockResolvedValue({
      success: true,
      message: 'Published 1 session',
    });
    const { user, onPublished } = await open([MOCK_DRAFT_SESSION]);

    expect(
      await screen.findByText('1 draft session will be published to the team.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/override reason/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Publish' }));

    await waitFor(() => {
      expect(mockPublish).toHaveBeenCalledWith(
        [MOCK_DRAFT_SESSION.session_id],
        '',
      );
    });
    expect(mockToaster.update).toHaveBeenCalledWith(expect.any(String), {
      type: 'success',
      title: 'Published 1 session',
    });
    expect(onPublished).toHaveBeenCalled();
  });

  test('requires an override reason for blocking conflicts', async () => {
    mockPublish.mockResolvedValue({
      success: true,
      message: 'Published 2 sessions',
    });
    const { user } = await open([MOCK_DRAFT_SESSION, MOCK_BLOCKED_SESSION]);

    const publish = await screen.findByRole('button', {
      name: /publish anyway/i,
    });
    expect(
      screen.getByText('1 session with blocking conflicts'),
    ).toBeInTheDocument();
    expect(publish).toBeDisabled();

    await user.type(screen.getByRole('textbox'), 'Shared court this week');
    expect(publish).toBeEnabled();

    await user.click(publish);

    await waitFor(() => {
      expect(mockPublish).toHaveBeenCalledWith(
        [MOCK_DRAFT_SESSION.session_id, MOCK_BLOCKED_SESSION.session_id],
        'Shared court this week',
      );
    });
  });

  test('skips sessions that are not drafts', async () => {
    const [completed] = MOCK_TRAINING_SESSION_RESPONSE.data;
    await open([
      { ...completed, conflicts: [], suggested_venues: [] },
    ] as Array<TrainingSessionWithDetails>);

    expect(
      await screen.findByText(/Only draft sessions can be published./),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  });

  test('keeps the dialog open and reports a failure', async () => {
    mockPublish.mockResolvedValue({ success: false, message: 'Nope' });
    const { user, onPublished } = await open([MOCK_DRAFT_SESSION]);

    await user.click(await screen.findByRole('button', { name: 'Publish' }));

    await waitFor(() => {
      expect(mockToaster.update).toHaveBeenCalledWith(expect.any(String), {
        type: 'error',
        title: 'Nope',
      });
    });
    expect(onPublished).not.toHaveBeenCalled();
    expect(screen.getByText('Publish Sessions')).toBeInTheDocument();
  });

  test('offers one message for the published sessions still to come', async () => {
    mockPublish.mockResolvedValue({ success: true, message: 'Published' });
    const { user } = await open([
      { ...MOCK_DRAFT_SESSION, date: '2020-01-01' },
      { ...MOCK_DRAFT_SESSION, session_id: 'draft-9', date: '2099-12-24' },
    ]);

    await user.click(await screen.findByRole('button', { name: 'Publish' }));

    await waitFor(() =>
      expect(openShare).toHaveBeenCalledWith({
        kind: 'upcoming',
        events: [expect.objectContaining({ date: '2099-12-24' })],
      }),
    );
  });

  test('offers no message for past sessions', async () => {
    mockPublish.mockResolvedValue({ success: true, message: 'Published' });
    const { user, onPublished } = await open([
      { ...MOCK_DRAFT_SESSION, date: '2020-01-01' },
    ]);

    await user.click(await screen.findByRole('button', { name: 'Publish' }));

    await waitFor(() => expect(onPublished).toHaveBeenCalled());
    expect(openShare).not.toHaveBeenCalled();
  });
});
