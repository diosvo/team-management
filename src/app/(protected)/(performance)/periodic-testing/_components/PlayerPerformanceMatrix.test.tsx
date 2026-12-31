import { head } from 'es-toolkit';
import { nth } from 'es-toolkit/compat';

import {
  createTestResult,
  removeTestResult,
  updateTestResult,
} from '@/actions/test-result';
import usePermissions from '@/hooks/use-permissions';
import {
  MOCK_TEST_PLAYER_2,
  MOCK_TEST_RESULT,
  MOCK_TEST_RESULT_DATE,
  MOCK_TEST_RESULT_INPUT,
  MOCK_TEST_RESULT_RESPONSE,
  MOCK_TEST_TYPE,
  MOCK_TEST_TYPE_2,
} from '@/test/mocks/periodic-testing';
import { MOCK_PLAYER, MOCK_USER } from '@/test/mocks/user';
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
} from '@/test/utilities';
import type { TestResult } from '@/types/periodic-testing';

import PlayerPerformanceMatrix from './PlayerPerformanceMatrix';

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

vi.mock('@/actions/test-result', () => ({
  createTestResult: vi.fn(),
  updateTestResult: vi.fn(),
  removeTestResult: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

// The first player's second-type cell is empty: the create path
const FIRST_RESULT = MOCK_TEST_RESULT_INPUT.result;

describe('PlayerPerformanceMatrix', () => {
  const mockUsePermissions = vi.mocked(usePermissions);
  const mockCreate = vi.mocked(createTestResult);
  const mockUpdate = vi.mocked(updateTestResult);
  const mockDelete = vi.mocked(removeTestResult);

  const setup = ({
    result = MOCK_TEST_RESULT_RESPONSE,
    canEdit = true,
    params = {},
  }: {
    result?: TestResult;
    canEdit?: boolean;
    params?: Record<string, unknown>;
  } = {}) => {
    mockUsePermissions.mockReturnValue(
      createPermissionsMock({
        can: () => canEdit,
      }),
    );
    mockUseQueryStates({
      page: 1,
      q: '',
      date: '',
      type: [],
      ...params,
    });

    return renderWithUI(
      <PlayerPerformanceMatrix result={result} date={MOCK_TEST_RESULT_DATE} />,
    );
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup({});

    await expectNoA11yViolations(container);
  });

  test('renders a column header with its unit for each test type', () => {
    setup();

    expect(screen.getByText(MOCK_TEST_TYPE.name)).toBeInTheDocument();
    expect(screen.getByText(`(${MOCK_TEST_TYPE.unit})`)).toBeInTheDocument();
    expect(screen.getByText(MOCK_TEST_TYPE_2.name)).toBeInTheDocument();
    expect(screen.getByText(`(${MOCK_TEST_TYPE_2.unit})`)).toBeInTheDocument();
  });

  test('renders a row for each player with their scores', () => {
    setup();

    expect(screen.getByText(MOCK_USER.name)).toBeInTheDocument();
    expect(screen.getByText(MOCK_TEST_PLAYER_2.name)).toBeInTheDocument();
    expect(screen.getByText(FIRST_RESULT)).toBeInTheDocument();
  });

  test('shows the empty state when there are no players', () => {
    setup({ result: { ...MOCK_TEST_RESULT_RESPONSE, players: [] } });

    expect(screen.getByText('No test result found')).toBeInTheDocument();
  });

  test('filters the players by the search query', () => {
    setup({ params: { q: MOCK_USER.name.toLowerCase() } });

    expect(screen.getByText(MOCK_USER.name)).toBeInTheDocument();
    expect(screen.queryByText(MOCK_TEST_PLAYER_2.name)).not.toBeInTheDocument();
  });

  test('restricts the columns to the selected test types', () => {
    setup({ params: { type: [MOCK_TEST_TYPE.name] } });

    expect(screen.getByText(MOCK_TEST_TYPE.name)).toBeInTheDocument();
    expect(screen.queryByText(MOCK_TEST_TYPE_2.name)).not.toBeInTheDocument();
  });

  test('updates an existing result when a filled cell is committed', async () => {
    mockUpdate.mockResolvedValue({ success: true, message: 'Updated' });

    const { user } = setup();

    await user.click(screen.getByText(FIRST_RESULT));
    const input = await screen.findByRole('textbox');
    await user.clear(input);
    await user.type(input, '5{Enter}');

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith({
        result_id: MOCK_TEST_RESULT.result_id,
        result: '5',
      });
    });
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test('reads a comma as the decimal separator', async () => {
    mockUpdate.mockResolvedValue({ success: true, message: 'Updated' });

    const { user } = setup();

    await user.click(screen.getByText(FIRST_RESULT));
    const input = await screen.findByRole('textbox');
    await user.clear(input);
    await user.type(input, '11,70{Enter}');

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith({
        result_id: MOCK_TEST_RESULT.result_id,
        result: '11.7',
      });
    });
  });

  test('keeps the saved score when the draft is not a number', async () => {
    const { user } = setup();

    await user.click(screen.getByText(FIRST_RESULT));
    const input = await screen.findByRole('textbox');
    await user.clear(input);
    await user.type(input, 'abc{Enter}');

    await waitFor(() => {
      expect(mockToaster.create).toHaveBeenCalledWith({
        type: 'error',
        title: 'Numbers only',
      });
    });
    expect(await screen.findByText(FIRST_RESULT)).toBeInTheDocument();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });

  test('creates a result when an empty cell is committed', async () => {
    mockCreate.mockResolvedValue({ success: true, message: 'Created' });

    const { user } = setup();

    // The first player has no second-type score yet (placeholder cell).
    const emptyCell = head(screen.getAllByText('-'))!;
    await user.click(emptyCell);
    const input = await screen.findByRole('textbox');
    await user.type(input, '10{Enter}');

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith([
        {
          player_id: MOCK_PLAYER.id,
          type_id: MOCK_TEST_TYPE_2.type_id,
          date: MOCK_TEST_RESULT_DATE,
          result: '10',
        },
      ]);
    });
  });

  test('deletes the result when a filled cell is cleared to empty', async () => {
    mockDelete.mockResolvedValue({ success: true, message: 'Deleted' });

    const { user } = setup();

    await user.click(screen.getByText(FIRST_RESULT));
    const input = await screen.findByRole('textbox');
    await user.clear(input);
    await user.type(input, '{Enter}');

    await waitFor(() => {
      expect(mockDelete).toHaveBeenCalledWith(MOCK_TEST_RESULT.result_id);
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test('reverts the draft and shows an error toast when a save fails', async () => {
    mockUpdate.mockResolvedValue({ success: false, message: 'Save failed' });

    const { user } = setup();

    await user.click(screen.getByText(FIRST_RESULT));
    const input = await screen.findByRole('textbox');
    await user.clear(input);
    await user.type(input, '5{Enter}');

    await waitFor(() => {
      expect(mockToaster.update).toHaveBeenCalledWith('toast-id', {
        type: 'error',
        title: 'Save failed',
      });
    });
    expect(await screen.findByText(FIRST_RESULT)).toBeInTheDocument();
    expect(screen.queryByText('5')).not.toBeInTheDocument();
  });

  test('restores the score and shows an error toast when a delete fails', async () => {
    mockDelete.mockResolvedValue({ success: false, message: 'Delete failed' });

    const { user } = setup();

    await user.click(screen.getByText(FIRST_RESULT));
    const input = await screen.findByRole('textbox');
    await user.clear(input);
    await user.type(input, '{Enter}');

    await waitFor(() => {
      expect(mockToaster.update).toHaveBeenCalledWith('toast-id', {
        type: 'error',
        title: 'Delete failed',
      });
    });
    expect(await screen.findByText(FIRST_RESULT)).toBeInTheDocument();
  });

  test('reverts and does nothing when an empty cell is left empty', async () => {
    const { user } = setup();

    // The first player has no second-type score yet (placeholder cell).
    const emptyCell = head(screen.getAllByText('-'))!;
    await user.click(emptyCell);
    const input = await screen.findByRole('textbox');
    await user.type(input, '{Enter}');

    await waitFor(() => {
      expect(mockCreate).not.toHaveBeenCalled();
    });
    expect(mockDelete).not.toHaveBeenCalled();
  });

  test('adopts a revalidated server value for an uncommitted cell', () => {
    const { rerender } = setup();

    expect(screen.getByText(FIRST_RESULT)).toBeInTheDocument();

    const updatedResult: TestResult = {
      ...MOCK_TEST_RESULT_RESPONSE,
      players: [
        {
          ...head(MOCK_TEST_RESULT_RESPONSE.players)!,
          tests: {
            [MOCK_TEST_TYPE.name]: {
              result_id: MOCK_TEST_RESULT.result_id,
              result: '9.900',
            },
          },
        },
        nth(MOCK_TEST_RESULT_RESPONSE.players, 1)!,
      ],
    };

    rerender(
      <PlayerPerformanceMatrix
        result={updatedResult}
        date={MOCK_TEST_RESULT_DATE}
      />,
    );

    expect(screen.getByText('9.900')).toBeInTheDocument();
    expect(screen.queryByText(FIRST_RESULT)).not.toBeInTheDocument();
  });

  test('does not allow editing without the edit permission', async () => {
    const { user } = setup({ canEdit: false });

    await user.click(screen.getByText(FIRST_RESULT));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  test('reverts when a cell has a value but no resultId and is cleared', async () => {
    // Defensive: a result without result_id
    const resultWithValueNoId: TestResult = {
      ...MOCK_TEST_RESULT_RESPONSE,
      players: [
        {
          ...head(MOCK_TEST_RESULT_RESPONSE.players)!,
          tests: {
            [MOCK_TEST_TYPE.name]: {
              result_id: undefined as unknown as string,
              result: '4.500',
            },
          },
        },
        nth(MOCK_TEST_RESULT_RESPONSE.players, 1)!,
      ],
    };

    const { user } = setup({ result: resultWithValueNoId });

    await user.click(screen.getByText('4.500'));
    const input = await screen.findByRole('textbox');
    await user.clear(input);
    await user.keyboard('{Enter}');

    // Should not call delete (no resultId) and not call create (value is empty).
    await waitFor(() => expect(mockDelete).not.toHaveBeenCalled());
    expect(mockCreate).not.toHaveBeenCalled();
  });

  test('locks the cells until the picked date has loaded', async () => {
    const { user } = setup({ params: { date: '2020-01-01' } });

    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
    await user.click(screen.getByText(FIRST_RESULT));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
