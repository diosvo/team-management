import {
  act,
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';

import { RemoveAccounts } from './RemoveAccounts';

describe('RemoveAccounts', () => {
  const onConfirm = vi.fn();

  const open = async (count = 2) => {
    const view = renderWithUI(<RemoveAccounts.Viewport />);

    await act(async () => {
      RemoveAccounts.open('remove-accounts', { count, onConfirm });
    });

    return view;
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    await open();

    await expectNoA11yViolations(await screen.findByRole('dialog'));
  });

  test('names how many accounts are deleted', async () => {
    await open(2);

    expect(await screen.findByText('Delete 2 accounts')).toBeInTheDocument();
  });

  test('needs a reason before deleting, and passes it on trimmed', async () => {
    const { user } = await open();

    const confirm = await screen.findByRole('button', { name: /^delete$/i });
    expect(confirm).toBeDisabled();

    await user.type(screen.getByRole('textbox'), '   ');
    expect(confirm).toBeDisabled();

    await user.type(screen.getByRole('textbox'), 'Added twice ');
    await user.click(confirm);

    expect(onConfirm).toHaveBeenCalledWith('Added twice');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });
});
