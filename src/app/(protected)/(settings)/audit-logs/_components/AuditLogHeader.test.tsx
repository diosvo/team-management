import usePermissions from '@/hooks/use-permissions';
import {
  createPermissionsMock,
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import AuditLogHeader from './AuditLogHeader';

vi.mock('@/hooks/use-permissions', () => ({ default: vi.fn() }));

describe('AuditLogHeader', () => {
  const setup = (isAdmin: boolean) => {
    vi.mocked(usePermissions).mockReturnValue(
      createPermissionsMock({ isAdmin }),
    );
    return renderWithUI(<AuditLogHeader />);
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup(true);

    await expectNoA11yViolations(container);
  });

  test('links admins to the Better Auth dashboard in a new tab', () => {
    setup(true);

    const link = screen.getByRole('link', { name: 'Sign-in history' });
    expect(link).toHaveAttribute('href', 'https://dash.better-auth.com');
    expect(link).toHaveAttribute('target', '_blank');
  });

  test('renders nothing for captains, so no empty row takes a gap', () => {
    const { container } = setup(false);

    expect(container).toBeEmptyDOMElement();
  });
});
