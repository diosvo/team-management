import { NO_EMAIL_DOMAIN } from '@/utils/constants';
import { AccountStatus } from '@/utils/enum';

import { createAccounts } from '@/actions/account';
import type { Account } from '@/db/account';
import { MOCK_ACCOUNT, MOCK_INVITED_ACCOUNT } from '@/test/mocks/account';
import { MOCK_USER } from '@/test/mocks/user';
import {
  createToasterMock,
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';

import AddMembers from './AddMembers';
import { UpdateAccount } from './UpdateAccount';

vi.mock('@/actions/account', () => ({
  createAccounts: vi.fn(),
}));

vi.mock('./UpdateAccount', () => ({
  UpdateAccount: { open: vi.fn() },
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

// A low row limit keeps the limit test fast
vi.mock('@/schemas/user', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/schemas/user')>()),
  MAX_NEW_MEMBERS: 3,
}));

type StubProps = {
  name: string;
  value: Array<string>;
  onValueChange: (details: { value: Array<string> }) => void;
  onInteractOutside: () => void;
};

/** A select stub: shows its value; a click picks `next` and blurs. */
const { selectStub } = vi.hoisted(() => ({
  selectStub:
    (next: string) =>
    ({ name, value, onValueChange, onInteractOutside }: StubProps) => (
      <button
        type="button"
        aria-label={name}
        onClick={() => {
          onValueChange({ value: [next] });
          onInteractOutside();
        }}
      >
        {value[0] ?? 'none'}
      </button>
    ),
}));

vi.mock('@/components/user/RolePositionSelection', () => ({
  RoleSelection: selectStub('coach'),
}));
vi.mock('@/components/user/StateSelection', () => ({
  StateSelection: selectStub('inactive'),
}));

describe('AddMembers', () => {
  const mockCreateAccounts = vi.mocked(createAccounts);
  const NAME = 'Hoang Nguyen';
  const EMAIL = MOCK_USER.email;

  const setup = (members: Array<Account> = [MOCK_ACCOUNT]) =>
    renderWithUI(<AddMembers members={members} />);

  const openDialog = async (members?: Array<Account>) => {
    const view = setup(members);
    await view.user.click(screen.getByRole('button', { name: /Add/ }));
    await screen.findByText('Add Members');
    return view;
  };

  const names = () => screen.getAllByLabelText(/fullname/i);
  const emails = () => screen.getAllByLabelText(/email/i);
  const addRow = () => screen.getByRole('button', { name: 'Add another' });
  const submitButton = (label = 'Add member') =>
    screen.findByRole('button', { name: label });

  /** Opens the dialog with two filled rows. */
  const fillTwo = async () => {
    const view = await openDialog();
    await view.user.click(addRow());
    await view.user.type(names()[0]!, NAME);
    await view.user.type(emails()[0]!, EMAIL);
    await view.user.type(names()[1]!, 'Minh Tran Van');
    const submit = await submitButton('Add 2 members');
    await waitFor(() => expect(submit).toBeEnabled());
    return { ...view, submit };
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    await openDialog();

    await expectNoA11yViolations();
  });

  test('renders the trigger button', () => {
    setup();

    expect(screen.getByRole('button', { name: /Add/ })).toBeInTheDocument();
  });

  test('opens a table with one row and no remove button', async () => {
    await openDialog();

    const headers = screen
      .getAllByRole('columnheader')
      .map((header) => header.textContent);
    expect(headers).toEqual(['Fullname *', 'Email', 'State *', 'Role *']);
    expect(names()).toHaveLength(1);
    // New rows start Active
    expect(
      screen.getByRole('button', { name: 'users.0.state' }),
    ).toHaveTextContent('active');
    expect(screen.getByText('1 member · up to 3')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Leave an email blank to add them now and invite them later.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Member 1/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Remove member/ }),
    ).not.toBeInTheDocument();
  });

  test('picks state and role per row, leaving DOB and position unset', async () => {
    mockCreateAccounts.mockResolvedValue({
      success: true,
      message: 'Added',
      data: { failed: [] },
    });
    const { user } = await openDialog();

    await user.type(names()[0]!, NAME);
    await user.click(screen.getByRole('button', { name: 'users.0.state' }));
    await user.click(screen.getByRole('button', { name: 'users.0.role' }));
    const submit = await submitButton();
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockCreateAccounts).toHaveBeenCalledWith({
        users: [
          expect.objectContaining({
            state: 'inactive',
            role: 'coach',
            dob: null,
          }),
        ],
      });
    });
  });

  test('keeps the submit button disabled while the form is invalid', async () => {
    await openDialog();

    expect(await submitButton()).toBeDisabled();
    expect(mockCreateAccounts).not.toHaveBeenCalled();
  });

  test('adds and removes rows', async () => {
    const { user } = await openDialog();

    await user.click(addRow());

    expect(names()).toHaveLength(2);
    expect(
      screen.getByRole('columnheader', { name: 'Actions' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 members · up to 3')).toBeInTheDocument();
    expect(await submitButton('Add 2 members')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove member 2' }));

    expect(names()).toHaveLength(1);
    expect(await submitButton()).toBeInTheDocument();
  });

  test('stops adding rows at the limit', async () => {
    const view = await openDialog();

    const { user } = view;
    await user.click(addRow());
    await user.click(addRow());

    expect(names()).toHaveLength(3);
    expect(addRow()).toBeDisabled();
  });

  test('flags an email repeated across rows', async () => {
    const { user } = await openDialog();

    await user.click(addRow());
    await user.type(emails()[0]!, EMAIL);
    await user.type(emails()[1]!, EMAIL.toUpperCase());

    // The message is the icon's name and tooltip, not text under the input
    expect(
      await screen.findByRole('img', {
        name: 'This email is already used in another row',
      }),
    ).toBeInTheDocument();
    expect(emails()[1]).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.queryByText('This email is already used in another row'),
    ).not.toBeInTheDocument();
    expect(await submitButton('Add 2 members')).toBeDisabled();
  });

  test('submits every row in one call', async () => {
    mockCreateAccounts.mockResolvedValue({
      success: true,
      message: 'Added',
      data: { failed: [] },
    });
    const { user, submit } = await fillTwo();

    await user.click(submit);

    await waitFor(() => {
      expect(mockCreateAccounts).toHaveBeenCalledWith({
        users: [
          expect.objectContaining({ name: NAME, email: EMAIL }),
          expect.objectContaining({ name: 'Minh Tran Van', email: '' }),
        ],
      });
    });
  });

  test('clears back to one blank row after a successful add', async () => {
    mockCreateAccounts.mockResolvedValue({
      success: true,
      message: 'Added',
      data: { failed: [] },
    });
    const { user, submit } = await fillTwo();

    await user.click(submit);

    await waitFor(() => expect(names()).toHaveLength(1));
    expect(names()[0]).toHaveValue('');
  });

  test('keeps only the rows the server refused, with its reason', async () => {
    mockCreateAccounts.mockResolvedValue({
      success: false,
      message: 'Added 1 of 2 members.',
      data: { failed: [{ index: 1, message: 'Email taken', field: 'email' }] },
    });
    const { user, submit } = await fillTwo();

    await user.click(submit);

    await waitFor(() => expect(names()).toHaveLength(1));
    expect(names()[0]).toHaveValue('Minh Tran Van');
    expect(
      await screen.findByRole('img', { name: 'Email taken' }),
    ).toBeInTheDocument();
    expect(emails()[0]).toHaveAttribute('aria-invalid', 'true');
    expect(await submitButton()).toBeDisabled();

    // Editing the email clears the server's reason
    await user.type(emails()[0]!, 'new@example.com');

    await waitFor(() =>
      expect(
        screen.queryByRole('img', { name: 'Email taken' }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(async () => expect(await submitButton()).toBeEnabled());
  });

  test('drops a refused row’s reason along with the row', async () => {
    mockCreateAccounts.mockResolvedValue({
      success: false,
      message: 'Added 0 of 2 members.',
      data: {
        failed: [
          { index: 0, message: 'First failed', field: null },
          { index: 1, message: 'Second failed', field: null },
        ],
      },
    });
    const { user, submit } = await fillTwo();

    await user.click(submit);
    // No single input at fault: the name input carries it
    await screen.findByRole('img', { name: 'First failed' });
    expect(names()[0]).toHaveAttribute('aria-invalid', 'true');
    const removeFirst = screen.getByRole('button', { name: 'Remove member 1' });
    // Enabled once the submit transition ends
    await waitFor(() => expect(removeFirst).toBeEnabled());
    await user.click(removeFirst);

    expect(
      screen.queryByRole('img', { name: 'First failed' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Second failed' }),
    ).toBeInTheDocument();
  });

  test('keeps the form as entered when the whole submit fails', async () => {
    mockCreateAccounts.mockResolvedValue({
      success: false,
      message: 'Too many',
    });
    const { user, submit } = await fillTwo();

    await user.click(submit);

    await waitFor(() => expect(mockCreateAccounts).toHaveBeenCalled());
    expect(names()).toHaveLength(2);
    expect(names()[0]).toHaveValue(NAME);
  });

  test('shows an error’s message in a tooltip on hover', async () => {
    const { user } = await openDialog();

    await user.type(names()[0]!, 'abc');
    await user.hover(
      await screen.findByRole('img', { name: /at least 6 characters/i }),
    );

    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /at least 6 characters/i,
    );
  });

  describe('duplicate names', () => {
    test('warns nothing for a blank or new name', async () => {
      const { user } = await openDialog();

      expect(screen.queryByText(/already listed/)).not.toBeInTheDocument();
      await user.type(names()[0]!, NAME);
      expect(screen.queryByText(/already listed/)).not.toBeInTheDocument();
    });

    test('lists the member already using the name', async () => {
      const { user } = await openDialog();

      await user.type(names()[0]!, MOCK_ACCOUNT.name);
      await user.click(
        await screen.findByRole('button', {
          name: 'Someone with this name is already listed',
        }),
      );

      expect(await screen.findByText(MOCK_ACCOUNT.email)).toBeInTheDocument();
      expect(screen.getByText('Activated')).toBeInTheDocument();
    });

    test('counts several matches and shows "No email" for placeholders', async () => {
      const { user } = await openDialog([
        MOCK_ACCOUNT,
        {
          ...MOCK_INVITED_ACCOUNT,
          name: MOCK_ACCOUNT.name,
          email: `x@${NO_EMAIL_DOMAIN}`,
          status: AccountStatus.NO_EMAIL,
        },
      ]);

      await user.type(names()[0]!, MOCK_ACCOUNT.name);
      await user.click(
        await screen.findByRole('button', {
          name: '2 people with this name are already listed',
        }),
      );

      expect((await screen.findAllByText('No email')).length).toBeGreaterThan(
        0,
      );
    });

    test('opens the existing account instead', async () => {
      const { user } = await openDialog();

      await user.type(names()[0]!, MOCK_ACCOUNT.name);
      await user.click(
        await screen.findByRole('button', { name: /already listed/ }),
      );
      await user.click(await screen.findByRole('button', { name: 'Open' }));

      expect(UpdateAccount.open).toHaveBeenCalledWith('update-account', {
        account: MOCK_ACCOUNT,
      });
      await waitFor(() => {
        expect(screen.queryByText('Add Members')).not.toBeInTheDocument();
      });
    });
  });
});
