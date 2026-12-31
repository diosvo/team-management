import { formatDate } from '@/utils/datetime';

import { createTestResult, getTestResult } from '@/actions/test-result';
import {
  MOCK_TEST_PLAYER_2,
  MOCK_TEST_RESULT_DATE,
  MOCK_TEST_RESULT_RESPONSE,
  MOCK_TEST_TYPE,
  MOCK_TEST_TYPE_2,
} from '@/test/mocks/periodic-testing';
import { MOCK_PLAYER, MOCK_USER as MOCK_ACCOUNT } from '@/test/mocks/user';
import {
  createToasterMock,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
  withFreshSWR,
} from '@/test/utilities';
import type { TestConfigurationSelection } from '@/types/periodic-testing';

import AddTestResultPageClient from './AddTestResultPageClient';

const mockReplace = vi.fn();

vi.mock('next/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/navigation')>();
  return {
    ...actual,
    useRouter: () => ({ replace: mockReplace }),
  };
});

vi.mock('@/actions/test-result', () => ({
  createTestResult: vi.fn(),
  getTestResult: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

const EMPTY_DATE = '2026-03-01';
const MOCK_USER = { ...MOCK_ACCOUNT, id: MOCK_PLAYER.id };

// Drive the internal selection state from the configuration step marker.
vi.mock('./TestResultConfiguration', () => ({
  default: ({
    setSelection,
  }: {
    setSelection: React.Dispatch<
      React.SetStateAction<TestConfigurationSelection>
    >;
  }) => (
    <>
      <button
        onClick={() =>
          setSelection({
            players: [MOCK_USER],
            types: [MOCK_TEST_TYPE, MOCK_TEST_TYPE_2],
            date: EMPTY_DATE,
          })
        }
      >
        configure
      </button>
      <button
        onClick={() =>
          setSelection((prev) => ({ ...prev, date: MOCK_TEST_RESULT_DATE }))
        }
      >
        open saved date
      </button>
    </>
  ),
}));

const cellName = (type: { name: string }, player: { name: string }) =>
  `${type.name} for ${player.name}`;

describe('AddTestResultPageClient', () => {
  const mockCreate = vi.mocked(createTestResult);
  const mockGetResult = vi.mocked(getTestResult);

  const setup = () => {
    mockUseQueryStates({ page: 1 });
    return renderWithUI(
      withFreshSWR(<AddTestResultPageClient dates={[MOCK_TEST_RESULT_DATE]} />),
    );
  };

  const cell = (type: { name: string }, player: { name: string }) =>
    screen.findByRole('textbox', { name: cellName(type, player) });

  setupTestLifecycle();

  beforeEach(() => {
    mockGetResult.mockImplementation(async (date) =>
      date === MOCK_TEST_RESULT_DATE
        ? MOCK_TEST_RESULT_RESPONSE
        : { headers: [], players: [] },
    );
  });

  test('renders both step cards', () => {
    setup();

    expect(screen.getByText('Test Configuration')).toBeInTheDocument();
    expect(screen.getByText('Test Result')).toBeInTheDocument();
  });

  test('keeps saving disabled until a score is typed', async () => {
    const { user } = setup();

    await user.click(screen.getByText('configure'));
    const input = await cell(MOCK_TEST_TYPE, MOCK_USER);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.type(input, '4,2');

    expect(
      await screen.findByRole('button', { name: 'Save 1 result' }),
    ).toBeEnabled();
  });

  test('saves only the typed cells and redirects on success', async () => {
    mockCreate.mockResolvedValue({ success: true, message: 'Saved' });
    const { user } = setup();

    await user.click(screen.getByText('configure'));
    await user.type(await cell(MOCK_TEST_TYPE, MOCK_USER), '4,20');
    await user.click(await screen.findByRole('button', { name: /^save 1/i }));

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith([
        {
          type_id: MOCK_TEST_TYPE.type_id,
          player_id: MOCK_USER.id,
          result: '4.2',
          date: EMPTY_DATE,
        },
      ]);
    });
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        `/periodic-testing?date=${EMPTY_DATE}`,
      );
    });
  });

  test('does not redirect when saving fails', async () => {
    mockCreate.mockResolvedValue({ success: false, message: 'Boom' });
    const { user } = setup();

    await user.click(screen.getByText('configure'));
    await user.type(await cell(MOCK_TEST_TYPE, MOCK_USER), '4');
    await user.click(await screen.findByRole('button', { name: /^save 1/i }));

    await waitFor(() => expect(mockCreate).toHaveBeenCalled());
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test('fills in the saved scores of a date and saves only the changes', async () => {
    mockCreate.mockResolvedValue({ success: true, message: 'Saved' });
    const { user } = setup();

    await user.click(screen.getByText('open saved date'));

    expect(
      await screen.findByText(
        `Updating results from ${formatDate(MOCK_TEST_RESULT_DATE)}`,
      ),
    ).toBeInTheDocument();
    expect(await cell(MOCK_TEST_TYPE, MOCK_USER)).toHaveValue('4.500');
    const second = await cell(MOCK_TEST_TYPE, MOCK_TEST_PLAYER_2);
    expect(second).toHaveValue('5.100');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.clear(second);
    await user.type(second, '4.9');
    await user.type(await cell(MOCK_TEST_TYPE_2, MOCK_USER), '40');
    await user.click(
      await screen.findByRole('button', { name: 'Save 2 changes' }),
    );

    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith([
        {
          type_id: MOCK_TEST_TYPE_2.type_id,
          player_id: MOCK_PLAYER.id,
          result: '40',
          date: MOCK_TEST_RESULT_DATE,
        },
        {
          type_id: MOCK_TEST_TYPE.type_id,
          player_id: MOCK_TEST_PLAYER_2.id,
          result: '4.9',
          date: MOCK_TEST_RESULT_DATE,
        },
      ]);
    });
  });

  test('keeps typed scores when the date changes', async () => {
    const { user } = setup();

    await user.click(screen.getByText('configure'));
    await user.type(await cell(MOCK_TEST_TYPE, MOCK_USER), '4.1');
    await user.click(screen.getByText('open saved date'));

    await screen.findByText(/^Updating results from/);
    const input = await cell(MOCK_TEST_TYPE, MOCK_USER);
    expect(input).toHaveValue('4.1');
    expect(input).toHaveAccessibleDescription('was 4.500');
  });

  test('blocks saving while a score is not a number', async () => {
    const { user } = setup();

    await user.click(screen.getByText('configure'));
    await user.type(await cell(MOCK_TEST_TYPE, MOCK_USER), '4');
    await user.type(await cell(MOCK_TEST_TYPE_2, MOCK_USER), 'abc');

    expect(screen.getByRole('button', { name: /^save/i })).toBeDisabled();
  });

  test('offers a retry when a listed date comes back empty', async () => {
    mockGetResult.mockResolvedValue({ headers: [], players: [] });
    const { user } = setup();

    await user.click(screen.getByText('open saved date'));
    const retry = await screen.findByRole('button', { name: 'Try again' });

    mockGetResult.mockResolvedValue(MOCK_TEST_RESULT_RESPONSE);
    await user.click(retry);

    expect(await cell(MOCK_TEST_TYPE, MOCK_USER)).toHaveValue('4.500');
    expect(retry).not.toBeInTheDocument();
  });
});
