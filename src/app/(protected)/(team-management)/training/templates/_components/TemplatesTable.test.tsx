import { RepeatUnit } from '@/utils/enum';

import { removeTemplate } from '@/actions/session-template';
import usePermissions from '@/hooks/use-permissions';
import { MOCK_TEMPLATE } from '@/test/mocks/session-template';
import {
  createPermissionsMock,
  createToasterMock,
  expectNoA11yViolations,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';

import { GenerateSchedule } from './GenerateSchedule';
import TemplatesTable from './TemplatesTable';
import { UpsertTemplate } from './UpsertTemplate';

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

vi.mock('@/actions/session-template', () => ({
  removeTemplate: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

vi.mock('./UpsertTemplate', () => ({
  UpsertTemplate: { open: vi.fn(), Viewport: () => null },
}));

vi.mock('./GenerateSchedule', () => ({
  GenerateSchedule: { open: vi.fn(), Viewport: () => null },
}));

describe('TemplatesTable', () => {
  const PAUSED = {
    ...MOCK_TEMPLATE,
    template_id: 'template-2',
    name: 'Recovery every other day',
    repeat_every: 2,
    repeat_unit: RepeatUnit.DAY,
    days_of_week: [],
    is_active: false,
  };
  const TWICE_A_WEEK = {
    ...MOCK_TEMPLATE,
    template_id: 'template-3',
    name: 'Shooting',
    repeat_every: 2,
    days_of_week: [2, 4],
  };

  const setup = (can = true, data = [MOCK_TEMPLATE, PAUSED]) => {
    mockUseQueryStates({ page: 1 });
    vi.mocked(usePermissions).mockReturnValue(
      createPermissionsMock({ can: () => can }),
    );
    return renderWithUI(<TemplatesTable data={data} />);
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    setup();

    await expectNoA11yViolations();
  });

  test('describes each template', () => {
    setup(true, [MOCK_TEMPLATE, PAUSED, TWICE_A_WEEK]);

    expect(screen.getByText('Monday team training')).toBeInTheDocument();
    expect(screen.getByText('Mon 19:00-21:00')).toBeInTheDocument();
    expect(screen.getByText('Every week')).toBeInTheDocument();
    expect(screen.getByText('19:00-21:00')).toBeInTheDocument();
    expect(screen.getByText('Every 2 days')).toBeInTheDocument();
    expect(screen.getByText('Tue, Thu 19:00-21:00')).toBeInTheDocument();
    expect(screen.getByText('Every 2 weeks')).toBeInTheDocument();
    expect(screen.getByText('Paused')).toBeInTheDocument();
  });

  test('generates only from active templates', async () => {
    const { user } = setup();

    const buttons = screen.getAllByRole('button', { name: /generate/i });
    expect(buttons).toHaveLength(1);

    await user.click(buttons[0]!);

    expect(GenerateSchedule.open).toHaveBeenCalledWith('generate-schedule', {
      template: MOCK_TEMPLATE,
    });
    expect(UpsertTemplate.open).not.toHaveBeenCalled();
  });

  test('opens the template for editing on row click', async () => {
    const { user } = setup();

    await user.click(screen.getByText('Recovery every other day'));

    expect(UpsertTemplate.open).toHaveBeenCalledWith('update-template', {
      action: 'Update',
      item: PAUSED,
    });
  });

  test('shows a venue', () => {
    mockUseQueryStates({ page: 1 });
    renderWithUI(
      <TemplatesTable
        data={[
          { ...MOCK_TEMPLATE, location: { name: 'Court A' } },
        ]}
      />,
    );

    expect(screen.getByText('Court A')).toBeInTheDocument();
  });

  test('deletes the selected templates', async () => {
    vi.mocked(removeTemplate).mockResolvedValue({
      success: true,
      message: 'Removed',
    });
    const { user } = setup();

    await user.click(screen.getByRole('checkbox', { name: 'Select all rows' }));
    await user.click(screen.getByRole('button', { name: /delete/i }));

    await waitFor(() => expect(removeTemplate).toHaveBeenCalledTimes(2));
  });

  test('is read-only without edit permission', async () => {
    const { user } = setup(false);

    await user.click(screen.getByText('Recovery every other day'));

    expect(UpsertTemplate.open).not.toHaveBeenCalled();
  });

  test('hides generation without create permission', () => {
    setup(false);

    expect(
      screen.queryByRole('button', { name: /generate/i }),
    ).not.toBeInTheDocument();
  });
});
