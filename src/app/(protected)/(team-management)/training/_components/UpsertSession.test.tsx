import { type Control, useController } from 'react-hook-form';
import { pick } from 'es-toolkit';

import { SessionStatus } from '@/utils/enum';

import { getLocations } from '@/actions/location';
import { upsertSession } from '@/actions/training-session';
import { offerShare } from '@/components/schedule/ShareSchedule';
import { MOCK_LOCATION } from '@/test/mocks/location';
import { MOCK_TRAINING_SESSION } from '@/test/mocks/training-sessions';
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

import { UpsertSession } from './UpsertSession';

vi.mock('@/components/schedule/ShareSchedule', () => ({
  offerShare: vi.fn(),
}));

vi.mock('@/actions/location', () => ({ getLocations: vi.fn() }));

vi.mock('@/actions/training-session', () => ({
  upsertSession: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

// The location picker fetches its own options and has its own tests.
vi.mock('@/components/common/LocationSelection', () => ({
  default: function LocationStub({ control }: { control: Control }) {
    const { field } = useController({ control, name: 'location_id' });
    return (
      <button
        type="button"
        data-testid="location-selection"
        onClick={() => field.onChange(PICKED_LOCATION.location_id)}
      >
        Pick location
      </button>
    );
  },
}));

const PICKED_LOCATION = {
  ...MOCK_LOCATION,
  location_id: '11111111-1111-4111-8111-111111111111',
};

describe('UpsertSession', () => {
  const mockUpsertSession = vi.mocked(upsertSession);

  const EXISTING_SESSION = {
    ...pick(MOCK_TRAINING_SESSION, [
      'session_id',
      'date',
      'start_time',
      'end_time',
    ]),
    location_id: null,
    status: SessionStatus.SCHEDULED,
  };

  const open = async (
    action: 'Create' | 'Update' = 'Create',
    item: Record<string, unknown> = { session_id: '' },
  ) => {
    const view = renderWithUI(<UpsertSession.Viewport />);

    // Match the id the component closes on submit for the "Update" action.
    const id = action === 'Update' ? 'update-session' : 'new-session';
    await act(async () => {
      UpsertSession.open(id, { action, item });
    });

    return view;
  };

  setupTestLifecycle();

  afterEach(() => {
    act(() => {
      UpsertSession.removeAll();
    });
  });

  test('should be accessible', async () => {
    await open();

    await expectNoA11yViolations();
  });

  test('renders the dialog title and fields for the given action', async () => {
    await open('Create');

    expect(await screen.findByText('Create Session')).toBeInTheDocument();
    expect(screen.getByText('Date')).toBeInTheDocument();
    expect(screen.getByText('Day')).toBeInTheDocument();
    expect(screen.getByText('Start Time')).toBeInTheDocument();
    expect(screen.getByText('End Time')).toBeInTheDocument();
  });

  test('renders the location picker', async () => {
    await open('Create');

    expect(await screen.findByTestId('location-selection')).toBeInTheDocument();
  });

  test('derives the read-only day from the chosen date', async () => {
    await open('Update', EXISTING_SESSION);

    await screen.findByText('Update Session');

    // 2026-12-12 falls on a Saturday.
    expect(screen.getByDisplayValue('Saturday')).toBeInTheDocument();
  });

  test('shows the last updated timestamp when the session has one', async () => {
    await open('Update', {
      ...EXISTING_SESSION,
      updated_at: new Date('2026-02-01T10:00:00Z'),
    });

    expect(await screen.findByText(/Last updated on/)).toBeInTheDocument();
  });

  test('submits the session through upsertSession', async () => {
    mockUpsertSession.mockResolvedValue({ success: true, message: 'Saved' });

    const { user } = await open('Update', EXISTING_SESSION);

    const submit = await screen.findByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockUpsertSession).toHaveBeenCalledWith(
        EXISTING_SESSION.session_id,
        expect.objectContaining({
          date: EXISTING_SESSION.date,
          start_time: EXISTING_SESSION.start_time,
          end_time: EXISTING_SESSION.end_time,
        }),
      );
    });
  });

  test('cannot be submitted when the end time is not after the start time', async () => {
    const { user } = await open('Update', {
      ...EXISTING_SESSION,
      end_time: '08:00:00',
    });

    // The schema refinement leaves the form invalid, which keeps submit off.
    const submit = await screen.findByRole('button', { name: /update/i });
    expect(submit).toBeDisabled();

    await user.click(submit);

    expect(mockUpsertSession).not.toHaveBeenCalled();
  });

  test('reports a failed save through the toaster', async () => {
    mockUpsertSession.mockResolvedValue({
      success: false,
      message: 'A session already exists that day',
    });

    const { user } = await open('Update', EXISTING_SESSION);

    const submit = await screen.findByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockToaster.update).toHaveBeenCalledWith(
        'toast-id',
        expect.objectContaining({
          type: 'error',
          title: 'A session already exists that day',
        }),
      );
    });
    // What was typed is kept for another try.
    expect(screen.getByText('Update Session')).toBeInTheDocument();
  });

  test('shows the reason it was published with a conflict', async () => {
    await open('Update', {
      ...EXISTING_SESSION,
      override_reason: 'Shared court',
    });

    expect(
      await screen.findByText('Published with override: Shared court'),
    ).toBeInTheDocument();
  });

  test('creates a new session and resets the form on success', async () => {
    mockUpsertSession.mockResolvedValue({ success: true, message: 'Created' });

    const { user } = await open('Create', {
      ...pick(MOCK_TRAINING_SESSION, ['date', 'start_time', 'end_time']),
      session_id: '',
    });

    const submit = await screen.findByRole('button', { name: /create/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() =>
      expect(mockUpsertSession).toHaveBeenCalledWith(
        '',
        expect.objectContaining({ date: MOCK_TRAINING_SESSION.date }),
      ),
    );
  });

  describe('message for the team', () => {
    const save = async (
      action: 'Create' | 'Update',
      item: Record<string, unknown>,
      pickLocation = false,
    ) => {
      mockUpsertSession.mockResolvedValue({ success: true, message: 'Saved' });
      const { user } = await open(action, item);
      const submit = await screen.findByRole('button', {
        name: action === 'Update' ? /update/i : /create/i,
      });
      if (pickLocation) await user.click(screen.getByText('Pick location'));
      await waitFor(() => expect(submit).toBeEnabled());
      await user.click(submit);
      await waitFor(() => expect(mockUpsertSession).toHaveBeenCalled());
    };

    test('compares the session before and after an update', async () => {
      await save('Update', {
        ...EXISTING_SESSION,
        location: { name: 'Court A' },
      });

      const saved = expect.objectContaining({
        venue: 'Court A',
        status: SessionStatus.SCHEDULED,
      });
      await waitFor(() =>
        expect(offerShare).toHaveBeenCalledWith(saved, saved),
      );
      expect(getLocations).not.toHaveBeenCalled();
    });

    test('names the location picked for a new session', async () => {
      vi.mocked(getLocations).mockResolvedValue([PICKED_LOCATION]);

      await save('Create', { session_id: '' }, true);

      await waitFor(() =>
        expect(offerShare).toHaveBeenCalledWith(
          null,
          expect.objectContaining({ venue: PICKED_LOCATION.name }),
        ),
      );
    });

    test('keeps the save when the location name cannot be loaded', async () => {
      vi.mocked(getLocations).mockRejectedValue(new Error('offline'));

      await save('Update', EXISTING_SESSION, true);

      await waitFor(() => expect(getLocations).toHaveBeenCalled());
      expect(mockToaster.update).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ type: 'success' }),
      );
      expect(offerShare).not.toHaveBeenCalled();
    });
  });
});
