import { getTemplateImpact, upsertTemplate } from '@/actions/session-template';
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

import { UpsertTemplate } from './UpsertTemplate';

vi.mock('@/actions/session-template', () => ({
  getTemplateImpact: vi.fn(),
  upsertTemplate: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

vi.mock('@/components/common/LocationSelection', () => ({
  default: () => <div data-testid="location-selection" />,
}));

describe('UpsertTemplate', () => {
  const open = async (action: 'Add' | 'Update', item: object) => {
    const view = renderWithUI(<UpsertTemplate.Viewport />);
    const id = action === 'Update' ? 'update-template' : 'add-template';
    await act(async () => {
      UpsertTemplate.open(id, { action, item });
    });
    return view;
  };

  setupTestLifecycle();

  beforeEach(() => {
    vi.mocked(getTemplateImpact).mockResolvedValue([
      { date: '2026-11-09' },
      { date: '2026-11-16' },
    ] as Awaited<ReturnType<typeof getTemplateImpact>>);
    vi.mocked(upsertTemplate).mockResolvedValue({
      success: true,
      message: 'Saved',
    });
  });

  afterEach(() => {
    act(() => {
      UpsertTemplate.removeAll();
    });
  });

  test('should be accessible', async () => {
    await open('Add', { template_id: '' });

    await expectNoA11yViolations();
  });

  test('does not look up impact for a new template', async () => {
    await open('Add', { template_id: '' });

    expect(await screen.findByText('Add Template')).toBeInTheDocument();
    expect(getTemplateImpact).not.toHaveBeenCalled();
  });

  test('shows what changed and carries it over by default', async () => {
    const { user } = await open('Update', MOCK_TEMPLATE);

    await waitFor(() => {
      expect(getTemplateImpact).toHaveBeenCalledWith(MOCK_TEMPLATE.template_id);
    });
    expect(screen.queryByText('What changed?')).not.toBeInTheDocument();

    const start = screen.getByLabelText(/start time/i);
    await user.clear(start);
    await user.type(start, '18:00');

    expect(await screen.findByText('What changed?')).toBeInTheDocument();
    expect(
      screen.getByText(
        /^2 upcoming sessions came from .* You changed: start time\./,
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /update/i }));

    await waitFor(() => {
      expect(upsertTemplate).toHaveBeenCalledWith(
        MOCK_TEMPLATE.template_id,
        expect.objectContaining({ start_time: '18:00' }),
        { applyToUpcoming: true },
      );
    });
  });

  test('updates only the template when the carry-over is unticked', async () => {
    vi.mocked(getTemplateImpact).mockResolvedValue(
      Array.from({ length: 7 }, (_, i) => ({
        date: `2026-11-${String(i + 10)}`,
      })) as Awaited<ReturnType<typeof getTemplateImpact>>,
    );
    const { user } = await open('Update', MOCK_TEMPLATE);

    const end = screen.getByLabelText(/end time/i);
    await user.clear(end);
    await user.type(end, '22:00');

    // A long list is cut short.
    expect(await screen.findByText(/15\/11\/2026, \.\.\./)).toBeInTheDocument();
    await user.click(
      screen.getByRole('checkbox', { name: 'Apply these changes to them' }),
    );
    await user.click(screen.getByRole('button', { name: /update/i }));

    await waitFor(() =>
      expect(upsertTemplate).toHaveBeenCalledWith(
        MOCK_TEMPLATE.template_id,
        expect.objectContaining({ end_time: '22:00' }),
        { applyToUpcoming: false },
      ),
    );
  });

  test('pauses a template', async () => {
    const { user } = await open('Update', MOCK_TEMPLATE);

    await user.click(screen.getByRole('checkbox', { name: /active/i }));
    await user.click(screen.getByRole('button', { name: /update/i }));

    await waitFor(() =>
      expect(upsertTemplate).toHaveBeenCalledWith(
        MOCK_TEMPLATE.template_id,
        expect.objectContaining({ is_active: false }),
        { applyToUpcoming: false },
      ),
    );
  });

  test('adds a template and stays open for the next one', async () => {
    const { user } = await open('Add', { template_id: '' });

    await user.type(await screen.findByLabelText(/name/i), 'Friday shooting');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(upsertTemplate).toHaveBeenCalledWith(
        '',
        expect.objectContaining({ name: 'Friday shooting' }),
        { applyToUpcoming: false },
      ),
    );
    expect(screen.getByText('Add Template')).toBeInTheDocument();
  });

  test('explains an invalid name and time range', async () => {
    const { user } = await open('Update', MOCK_TEMPLATE);

    await user.clear(screen.getByLabelText(/name/i));
    const end = screen.getByLabelText(/end time/i);
    await user.clear(end);
    await user.type(end, '08:00');

    expect(screen.getByRole('button', { name: /update/i })).toBeDisabled();
  });

  test('keeps the dialog open when saving fails', async () => {
    vi.mocked(upsertTemplate).mockResolvedValue({
      success: false,
      message: 'Nope',
    });
    const { user } = await open('Update', MOCK_TEMPLATE);

    const submit = await screen.findByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() =>
      expect(mockToaster.update).toHaveBeenCalledWith(expect.any(String), {
        type: 'error',
        title: 'Nope',
      }),
    );
    expect(screen.getByText('Update Template')).toBeInTheDocument();
  });

  test('picks several weekdays from round toggles', async () => {
    const { user } = await open('Update', MOCK_TEMPLATE);

    const monday = screen.getByRole('button', { name: 'Monday' });
    const thursday = screen.getByRole('button', { name: 'Thursday' });
    expect(monday).toHaveAttribute('aria-pressed', 'true');
    expect(thursday).toHaveAttribute('aria-pressed', 'false');

    await user.click(thursday);
    expect(thursday).toHaveAttribute('aria-pressed', 'true');
    // The rhythm only shapes sessions generated next: a note, nothing to carry over.
    expect(
      await screen.findByText(/New days or repeat apply to sessions generated/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: 'Apply these changes to them' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /update/i }));

    await waitFor(() => {
      expect(upsertTemplate).toHaveBeenCalledWith(
        MOCK_TEMPLATE.template_id,
        expect.objectContaining({ days_of_week: [1, 4] }),
        { applyToUpcoming: false },
      );
    });
  });

  test('needs at least one weekday', async () => {
    const { user } = await open('Update', MOCK_TEMPLATE);

    await user.click(screen.getByRole('button', { name: 'Monday' }));

    expect(
      await screen.findByText('Pick at least one day.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /update/i })).toBeDisabled();
  });

  test('repeats every few days, without weekdays', async () => {
    const { user } = await open('Update', MOCK_TEMPLATE);

    const every = screen.getByRole('spinbutton', { name: 'Repeat every' });
    await user.clear(every);
    await user.type(every, '3');

    const unit = screen.getByRole('combobox', { name: 'Unit' });
    expect(unit).toHaveTextContent('weeks');
    await user.click(unit);
    // The hidden native <option> shares the name; click the Chakra item.
    const [item] = (
      await screen.findAllByRole('option', { name: 'days', hidden: true })
    ).filter((el) => el.dataset.part === 'item');
    await user.click(item!);

    expect(unit).toHaveTextContent('days');
    expect(screen.queryByText('Repeat on')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /update/i }));

    await waitFor(() => {
      expect(upsertTemplate).toHaveBeenCalledWith(
        MOCK_TEMPLATE.template_id,
        expect.objectContaining({ repeat_every: 3, repeat_unit: 'day' }),
        { applyToUpcoming: false },
      );
    });
  });

  test('changes the session type', async () => {
    const { user } = await open('Update', MOCK_TEMPLATE);

    await user.click(screen.getByRole('combobox', { name: 'Type' }));
    const options = await screen.findAllByRole('option', {
      name: 'Fitness',
      hidden: true,
    });
    // Skip the native <option> of Select.HiddenSelect; click the Chakra item.
    await user.click(options.find((el) => el.dataset.part === 'item')!);

    expect(await screen.findByText(/You changed: type\./)).toBeInTheDocument();
  });

  test('falls back to the defaults when the template leaves fields empty', async () => {
    await open('Add', {
      template_id: '',
      type: undefined,
      repeat_every: undefined,
      repeat_unit: undefined,
      days_of_week: undefined,
    });

    expect(screen.getByRole('combobox', { name: 'Type' })).toHaveTextContent(
      'Training',
    );
    expect(screen.getByRole('combobox', { name: 'Unit' })).toHaveTextContent(
      /week/i,
    );
  });

  test('picks no weekday when a weekly template has none yet', async () => {
    await open('Add', {
      template_id: '',
      repeat_unit: 'week',
      days_of_week: undefined,
    });

    expect(screen.getByRole('button', { name: 'Monday' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
