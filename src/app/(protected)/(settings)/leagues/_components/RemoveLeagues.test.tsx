import { MOCK_LEAGUE } from '@/test/mocks/league';
import {
  act,
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';

import { RemoveLeagues } from './RemoveLeagues';

describe('RemoveLeagues', () => {
  const onConfirm = vi.fn();

  const open = async () => {
    const view = renderWithUI(<RemoveLeagues.Viewport />);

    await act(async () => {
      RemoveLeagues.open('remove-leagues', {
        count: 2,
        leagues: [{ ...MOCK_LEAGUE, player_count: 8 }],
        onConfirm,
      });
    });

    return view;
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    await open();

    await expectNoA11yViolations(await screen.findByRole('dialog'));
  });

  test('lists the leagues that have players', async () => {
    await open();

    expect(await screen.findByText('Delete 2 leagues?')).toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent(
      `${MOCK_LEAGUE.name}: 8 players`,
    );
  });

  test.each([
    { button: 'Delete', calls: 1 },
    { button: 'Cancel', calls: 0 },
  ])('closes on $button', async ({ button, calls }) => {
    const { user } = await open();

    await user.click(await screen.findByRole('button', { name: button }));

    expect(onConfirm).toHaveBeenCalledTimes(calls);
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });
});
