import { MOCK_ACCOUNT } from '@/test/mocks/account';
import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import AccountHeader from './AccountHeader';

const { addMembersProps } = vi.hoisted(() => ({
  addMembersProps: { current: undefined as unknown },
}));

vi.mock('./AccountGuide', () => ({
  default: () => <button type="button">AccountGuide</button>,
}));

vi.mock('./AddMembers', () => ({
  default: (props: unknown) => {
    addMembersProps.current = props;
    return <button type="button">AddMembers</button>;
  },
}));

describe('AccountHeader', () => {
  setupTestLifecycle();

  test('renders the guide and the invite dialog without a title', () => {
    renderWithUI(<AccountHeader accounts={[MOCK_ACCOUNT]} />);

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'AccountGuide' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'AddMembers' }),
    ).toBeInTheDocument();
  });

  test('hands the accounts to the invite dialog for duplicate checks', () => {
    renderWithUI(<AccountHeader accounts={[MOCK_ACCOUNT]} />);

    expect(addMembersProps.current).toEqual({ members: [MOCK_ACCOUNT] });
  });
});
