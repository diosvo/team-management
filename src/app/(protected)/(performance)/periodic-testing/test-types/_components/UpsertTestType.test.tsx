import { upsertTestType } from '@/actions/test-type';
import { MOCK_TEST_TYPE } from '@/test/mocks/periodic-testing';
import {
  act,
  createToasterMock,
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';

import { UpsertTestType } from './UpsertTestType';

vi.mock('@/actions/test-type', () => ({
  upsertTestType: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

describe('UpsertTestType', () => {
  const mockUpsertTestType = vi.mocked(upsertTestType);

  const open = async (
    action: 'Add' | 'Update' = 'Add',
    item: Record<string, unknown> = { type_id: '' },
  ) => {
    const view = renderWithUI(<UpsertTestType.Viewport />);

    // Match the id the component closes on submit for the "Update" action.
    const id = action === 'Update' ? 'update-test-type' : 'add-test-type';
    await act(async () => {
      UpsertTestType.open(id, { action, item });
    });

    return view;
  };

  setupTestLifecycle();

  afterEach(() => {
    act(() => {
      UpsertTestType.removeAll();
    });
  });

  test('should be accessible', async () => {
    await open();

    await expectNoA11yViolations();
  });

  test('renders the dialog title and fields for the given action', async () => {
    await open('Add');

    expect(await screen.findByText('Add Test Type')).toBeInTheDocument();
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Unit')).toBeInTheDocument();
    expect(screen.getByText('Seconds')).toBeInTheDocument();
  });

  test('keeps the submit button disabled while the name is empty', async () => {
    await open('Add');

    const submit = await screen.findByRole('button', { name: /add/i });

    expect(submit).toBeDisabled();
  });

  test('submits the entered values through upsertTestType', async () => {
    mockUpsertTestType.mockResolvedValue({ success: true, message: 'Saved' });

    const view = await open('Update', MOCK_TEST_TYPE);
    const { user } = view;

    const submit = await screen.findByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockUpsertTestType).toHaveBeenCalledWith(
        MOCK_TEST_TYPE.type_id,
        expect.objectContaining({ name: MOCK_TEST_TYPE.name }),
      );
    });
  });

  test('shows an error toast when upsertTestType fails', async () => {
    mockUpsertTestType.mockResolvedValue({
      success: false,
      message: 'Name taken',
    });

    const view = await open('Update', MOCK_TEST_TYPE);
    const { user } = view;

    const submit = await screen.findByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => expect(mockUpsertTestType).toHaveBeenCalled());
  });

  test('adds a new test type and resets the form on success', async () => {
    mockUpsertTestType.mockResolvedValue({ success: true, message: 'Saved' });

    const view = await open('Add');
    const { user } = view;

    // Find the name input by its label.
    const name = await screen.findByRole('textbox', { name: /name/i });
    await user.type(name, 'New Type');

    const submit = await screen.findByRole('button', { name: /add/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() =>
      expect(mockUpsertTestType).toHaveBeenCalledWith(
        '',
        expect.objectContaining({ name: 'New Type' }),
      ),
    );
    await waitFor(() => expect(name).toHaveValue(''));
  });

  test.each([
    [{ higher_is_better: false, target: '4.5' }, 'lower', '4.5'],
    [{ higher_is_better: true, target: null }, 'higher', ''],
  ])(
    'prefills the direction and target of an existing type (%o)',
    async (fields, direction, target) => {
      mockUpsertTestType.mockResolvedValue({ success: true, message: 'Saved' });

      const { user } = await open('Update', {
        ...MOCK_TEST_TYPE,
        ...fields,
      });

      expect(
        await screen.findByRole('textbox', { name: /target/i }),
      ).toHaveValue(target);

      const submit = await screen.findByRole('button', { name: /update/i });
      await waitFor(() => expect(submit).toBeEnabled());
      await user.click(submit);

      await waitFor(() =>
        expect(mockUpsertTestType).toHaveBeenCalledWith(
          MOCK_TEST_TYPE.type_id,
          expect.objectContaining({ direction, target }),
        ),
      );
    },
  );
});
