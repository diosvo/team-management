import {
  createSessionsFromTemplate,
  getTemplatePreview,
} from '@/actions/session-template';
import { MOCK_TEMPLATE } from '@/test/mocks/session-template';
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

import { GenerateSchedule } from './GenerateSchedule';

vi.mock('@/actions/session-template', () => ({
  getTemplatePreview: vi.fn(),
  createSessionsFromTemplate: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

const PREVIEW = [
  {
    date: '2026-11-09',
    start_time: '19:00:00',
    end_time: '21:00:00',
    min_players: 6,
    exists: true,
    conflicts: [
      {
        code: 'duplicate' as const,
        severity: 'info' as const,
      },
    ],
  },
  {
    date: '2026-11-16',
    start_time: '19:00:00',
    end_time: '21:00:00',
    min_players: 6,
    exists: false,
    conflicts: [
      {
        code: 'venue_clash' as const,
        severity: 'blocking' as const,
        values: { kind: 'match' as const, time: '20:00' },
      },
    ],
  },
  {
    date: '2026-11-23',
    start_time: '19:00:00',
    end_time: '21:00:00',
    min_players: 6,
    exists: false,
    conflicts: [],
  },
];

describe('GenerateSchedule', () => {
  const open = async () => {
    const view = renderWithUI(<GenerateSchedule.Viewport />);
    await act(async () => {
      GenerateSchedule.open('generate-schedule', { template: MOCK_TEMPLATE });
    });
    return view;
  };

  setupTestLifecycle();

  beforeEach(() => {
    vi.mocked(getTemplatePreview).mockResolvedValue(PREVIEW);
  });

  afterEach(() => {
    act(() => {
      GenerateSchedule.removeAll();
    });
  });

  test('should be accessible', async () => {
    await open();
    await screen.findByText('2 new sessions');

    await expectNoA11yViolations();
  });

  test('previews the next 8 weeks by default', async () => {
    await open();

    expect(
      await screen.findByText('Generate from Monday team training'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(getTemplatePreview).toHaveBeenCalledWith(
        MOCK_TEMPLATE.template_id,
        8,
      );
    });
    expect(await screen.findByText('2 new sessions')).toBeInTheDocument();
    expect(screen.getByText('1 with blocking conflicts')).toBeInTheDocument();
    expect(screen.getByText('1 already generated')).toBeInTheDocument();
  });

  test('creates the new dates as drafts', async () => {
    vi.mocked(createSessionsFromTemplate).mockResolvedValue({
      success: true,
      message: 'Created 2 draft sessions',
    });
    const { user } = await open();

    await user.click(
      await screen.findByRole('button', { name: /create 2 drafts/i }),
    );

    await waitFor(() => {
      expect(createSessionsFromTemplate).toHaveBeenCalledWith(
        MOCK_TEMPLATE.template_id,
        8,
      );
    });
    expect(mockToaster.update).toHaveBeenCalledWith(expect.any(String), {
      type: 'success',
      title: 'Created 2 draft sessions',
    });
  });

  test('keeps the dialog open when generating fails', async () => {
    vi.mocked(createSessionsFromTemplate).mockResolvedValue({
      success: false,
      message: 'Nope',
    });
    const { user } = await open();

    await user.click(
      await screen.findByRole('button', { name: /create 2 drafts/i }),
    );

    await waitFor(() =>
      expect(mockToaster.update).toHaveBeenCalledWith(expect.any(String), {
        type: 'error',
        title: 'Nope',
      }),
    );
    expect(
      screen.getByText('Generate from Monday team training'),
    ).toBeInTheDocument();
  });

  test('previews again for another number of weeks, ignoring an empty one', async () => {
    const { user } = await open();
    await screen.findByText('2 new sessions');

    const weeks = screen.getByRole('spinbutton');
    await user.clear(weeks);
    await user.type(weeks, '2');

    await waitFor(() =>
      expect(getTemplatePreview).toHaveBeenLastCalledWith(
        MOCK_TEMPLATE.template_id,
        2,
      ),
    );
  });

  test('says so when no date falls in the window', async () => {
    vi.mocked(getTemplatePreview).mockResolvedValue([]);
    await open();

    expect(
      await screen.findByText('No dates in this window.'),
    ).toBeInTheDocument();
  });

  test('shows a placeholder while the preview loads', async () => {
    vi.mocked(getTemplatePreview).mockReturnValue(new Promise(() => {}));
    await open();

    expect(await screen.findByText('0 new sessions')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('cannot generate when every week already exists', async () => {
    vi.mocked(getTemplatePreview).mockResolvedValue([PREVIEW[0]!]);
    await open();

    expect(
      await screen.findByRole('button', { name: /create 0 drafts/i }),
    ).toBeDisabled();
  });
});
