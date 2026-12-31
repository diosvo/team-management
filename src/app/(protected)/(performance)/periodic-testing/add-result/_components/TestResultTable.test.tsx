import { head } from 'es-toolkit';

import {
  MOCK_TEST_CONFIGURATION,
  MOCK_TEST_PLAYER_2,
  MOCK_TEST_TYPE,
  MOCK_TEST_TYPE_2,
} from '@/test/mocks/periodic-testing';
import { MOCK_USER } from '@/test/mocks/user';
import {
  expectNoA11yViolations,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';
import type { TestConfigurationSelection } from '@/types/periodic-testing';

import TestResultTable from './TestResultTable';

const FIRST_KEY = `${MOCK_USER.id}-${MOCK_TEST_TYPE.type_id}`;

describe('TestResultTable', () => {
  const setup = ({
    configuration = MOCK_TEST_CONFIGURATION,
    saved = {},
    drafts = {},
  }: {
    configuration?: TestConfigurationSelection;
    saved?: Record<string, string>;
    drafts?: Record<string, string>;
  } = {}) => {
    const setSelection = vi.fn();
    const setDrafts = vi.fn();

    mockUseQueryStates({ page: 1 });

    const view = renderWithUI(
      <TestResultTable
        configuration={configuration}
        setSelection={setSelection}
        saved={saved}
        drafts={drafts}
        setDrafts={setDrafts}
      />,
    );

    return { ...view, setSelection, setDrafts };
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup({});

    await expectNoA11yViolations(container);
  });

  test('renders a column header with its unit for each type', () => {
    setup();

    expect(screen.getByText(MOCK_TEST_TYPE.name)).toBeInTheDocument();
    expect(screen.getByText(`(${MOCK_TEST_TYPE.unit})`)).toBeInTheDocument();
    expect(screen.getByText(MOCK_TEST_TYPE_2.name)).toBeInTheDocument();
  });

  test('renders a row for each player', () => {
    setup();

    expect(screen.getByText(MOCK_USER.name)).toBeInTheDocument();
    expect(screen.getByText(MOCK_TEST_PLAYER_2.name)).toBeInTheDocument();
  });

  test('shows the empty state when there are no players', () => {
    setup({ configuration: { ...MOCK_TEST_CONFIGURATION, players: [] } });

    expect(screen.getByText('No configuration set.')).toBeInTheDocument();
  });

  test('shows the empty state when there are no types', () => {
    setup({ configuration: { ...MOCK_TEST_CONFIGURATION, types: [] } });

    expect(screen.getByText('No configuration set.')).toBeInTheDocument();
  });

  test('removes a type when its column header is clicked', async () => {
    const { user, setSelection } = setup();

    await user.click(screen.getByText(MOCK_TEST_TYPE.name));

    const updater = setSelection.mock.calls.at(-1)?.[0];
    expect(updater(MOCK_TEST_CONFIGURATION).types).toEqual([MOCK_TEST_TYPE_2]);
  });

  test('removes a player when their name cell is clicked', async () => {
    const { user, setSelection } = setup();

    await user.click(screen.getByText(MOCK_USER.name));

    const updater = setSelection.mock.calls.at(-1)?.[0];
    expect(updater(MOCK_TEST_CONFIGURATION).players).toEqual([
      MOCK_TEST_PLAYER_2,
    ]);
  });

  test('records an entered score for the right player/type cell', async () => {
    const { user, setDrafts } = setup();

    const firstCell = head(screen.getAllByRole('textbox'))!;
    await user.type(firstCell, '5');

    const updater = setDrafts.mock.calls.at(-1)?.[0];
    expect(updater({})).toEqual({ [FIRST_KEY]: '5' });
  });

  test('leaves untested cells blank', () => {
    setup();

    expect(head(screen.getAllByRole('textbox'))).toHaveValue('');
  });

  test('tidies a typed score when leaving the cell', async () => {
    const { user, setDrafts } = setup({ drafts: { [FIRST_KEY]: '3,20' } });

    await user.click(head(screen.getAllByRole('textbox'))!);
    await user.tab();

    const updater = setDrafts.mock.calls.at(-1)?.[0];
    expect(updater({})).toEqual({ [FIRST_KEY]: '3.2' });
  });

  test('marks what each edit does to the saved scores', () => {
    setup({
      saved: {
        [FIRST_KEY]: '4.5',
        [`${MOCK_TEST_PLAYER_2.id}-${MOCK_TEST_TYPE.type_id}`]: '5.1',
      },
      drafts: {
        [FIRST_KEY]: '4.2',
        [`${MOCK_USER.id}-${MOCK_TEST_TYPE_2.type_id}`]: '40',
        [`${MOCK_TEST_PLAYER_2.id}-${MOCK_TEST_TYPE.type_id}`]: '',
        [`${MOCK_TEST_PLAYER_2.id}-${MOCK_TEST_TYPE_2.type_id}`]: 'x',
      },
    });

    const cells = screen.getAllByRole('textbox');
    expect(cells[0]).toHaveAccessibleDescription('was 4.5');
    expect(cells[1]).toHaveAccessibleDescription('new');
    expect(cells[2]).toHaveAccessibleDescription('stays 5.1');
    expect(cells[3]).toHaveAccessibleDescription('Numbers only');
    expect(cells[3]).toBeInvalid();
  });
});
