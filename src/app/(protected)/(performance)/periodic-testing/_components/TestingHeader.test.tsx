import usePermissions from '@/hooks/use-permissions';
import {
  createPermissionsMock,
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import TestingHeader from './TestingHeader';

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

describe('TestingHeader', () => {
  const mockUsePermissions = vi.mocked(usePermissions);

  const setup = (canCreate = false) => {
    mockUsePermissions.mockReturnValue(
      createPermissionsMock({
        can: vi.fn(() => canCreate),
      }),
    );

    return renderWithUI(<TestingHeader />);
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup(true);

    await expectNoA11yViolations(container);
  });

  test('always renders the page title', () => {
    setup();

    expect(screen.getByText('Periodic Testing')).toBeInTheDocument();
  });

  test('renders Upsert Result only when the user can create', () => {
    setup(true);

    expect(
      screen.getByRole('link', { name: /upsert result/i }),
    ).toHaveAttribute('href', '/periodic-testing/add-result');
  });

  test('hides Upsert Result when the user cannot create', () => {
    setup(false);

    expect(
      screen.queryByRole('link', { name: /upsert result/i }),
    ).not.toBeInTheDocument();
  });

  test('leaves Progression and Test Types to the sidebar', () => {
    setup(true);

    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});
