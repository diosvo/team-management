import type { ScheduleNotice } from '@/lib/schedule-notice';

import usePermissions from '@/hooks/use-permissions';
import {
  act,
  createPermissionsMock,
  createToasterMock,
  expectNoA11yViolations,
  mockToaster,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';

import {
  offerShare,
  openShare,
  ShareButton,
  ShareSchedule,
} from './ShareSchedule';

vi.mock('@/components/ui/toaster', () => createToasterMock());

vi.mock('@/hooks/use-permissions', () => ({ default: vi.fn() }));

const EVENT = {
  date: '2099-12-24',
  start: '20:00',
  end: '22:00',
  venue: 'Court A',
  opponent: null,
};
const NOTICE: ScheduleNotice = { kind: 'upcoming', events: [EVENT] };

describe('ShareSchedule', () => {
  const share = vi.fn();
  const writeText = vi.fn();

  const setup = async (notice = NOTICE) => {
    const view = renderWithUI(<ShareSchedule.Viewport />);
    // After userEvent.setup(), which installs its own clipboard
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    await act(async () => openShare(notice));
    return view;
  };

  setupTestLifecycle();

  beforeEach(() => {
    share.mockResolvedValue(undefined);
    writeText.mockResolvedValue(undefined);
    Object.assign(navigator, { share });
  });

  afterEach(() => {
    act(() => ShareSchedule.removeAll());
    Reflect.deleteProperty(navigator, 'share');
  });

  test('should be accessible', async () => {
    await setup();

    await expectNoA11yViolations();
  });

  test('shares the edited message and copies it as a backup', async () => {
    const { user } = await setup();

    const message = await screen.findByRole('textbox', { name: 'Message' });
    await user.clear(message);
    await user.type(message, 'See you there');
    await user.click(screen.getByRole('button', { name: 'Share' }));

    expect(share).toHaveBeenCalledWith({ text: 'See you there' });
    expect(writeText).toHaveBeenCalledWith('See you there');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  test('still shares when the backup copy is refused', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const { user } = await setup();

    await user.click(await screen.findByRole('button', { name: 'Share' }));

    expect(share).toHaveBeenCalled();
    expect(mockToaster.create).not.toHaveBeenCalled();
  });

  test('stays open without an error when the share menu is closed', async () => {
    share.mockRejectedValue(new DOMException('', 'AbortError'));
    const { user } = await setup();

    await user.click(await screen.findByRole('button', { name: 'Share' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(mockToaster.create).not.toHaveBeenCalled();
  });

  test('points to Copy when sharing fails', async () => {
    share.mockRejectedValue(new Error('blocked'));
    const { user } = await setup();

    await user.click(await screen.findByRole('button', { name: 'Share' }));

    expect(mockToaster.create).toHaveBeenCalledWith({
      type: 'error',
      title: "Couldn't open the share menu. Use Copy instead.",
    });
  });

  test('only copies where the browser has no share menu', async () => {
    Reflect.deleteProperty(navigator, 'share');
    const { user } = await setup();

    const copy = await screen.findByRole('button', { name: 'Copy' });
    expect(
      screen.queryByRole('button', { name: 'Share' }),
    ).not.toBeInTheDocument();
    await user.click(copy);

    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('20:00 - 22:00, Court A'),
    );
    expect(mockToaster.create).toHaveBeenCalledWith({
      type: 'success',
      title: 'Message copied. Paste it into your group chat.',
    });
  });

  test('says so when copying fails', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const { user } = await setup();

    await user.click(await screen.findByRole('button', { name: 'Copy' }));

    expect(mockToaster.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'error' }),
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('offerShare', () => {
  const open = vi.spyOn(ShareSchedule, 'open');
  const saved = { ...EVENT, status: 'scheduled' };

  beforeEach(() => {
    open.mockReset().mockResolvedValue(undefined);
  });

  afterAll(() => {
    open.mockRestore();
  });

  test('opens the message only when the team sees a change', () => {
    offerShare(saved, saved);
    expect(open).not.toHaveBeenCalled();

    offerShare(saved, { ...saved, venue: 'Court B' });
    expect(open).toHaveBeenCalledWith('share-schedule', {
      notice: expect.objectContaining({ kind: 'changed' }),
    });
  });

  describe('ShareButton', () => {
    const session = {
      date: EVENT.date,
      start_time: '20:00:00',
      end_time: '22:00:00',
      location: { name: 'Court A' },
    };
    const match = {
      date: EVENT.date,
      time: '19:30:00',
      away_team: { name: 'Hanoi' },
      location: null,
    };

    const setup = (ui: React.ReactElement, can = vi.fn(() => true)) => {
      vi.mocked(usePermissions).mockReturnValue(createPermissionsMock({ can }));
      return { can, ...renderWithUI(ui) };
    };

    test.each([
      ['training', <ShareButton key="s" session={session} />, null],
      ['matches', <ShareButton key="m" match={match} />, 'Hanoi'],
    ])('opens the message for %s', async (resource, ui, opponent) => {
      const { user, can } = setup(ui);

      await user.click(screen.getByRole('button', { name: 'Share to group' }));

      expect(can).toHaveBeenCalledWith(resource, 'edit');
      expect(open).toHaveBeenCalledWith('share-schedule', {
        notice: {
          kind: 'upcoming',
          events: [expect.objectContaining({ opponent })],
        },
      });
    });

    test('is hidden from members who cannot edit the schedule', () => {
      setup(
        <ShareButton session={session} />,
        vi.fn(() => false),
      );

      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });
});
