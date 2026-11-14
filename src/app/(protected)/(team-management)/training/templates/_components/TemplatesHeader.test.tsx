import usePermissions from '@/hooks/use-permissions';
import {
  createPermissionsMock,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import TemplatesHeader from './TemplatesHeader';
import { UpsertTemplate } from './UpsertTemplate';

vi.mock('@/hooks/use-permissions', () => ({ default: vi.fn() }));

vi.mock('./UpsertTemplate', () => ({ UpsertTemplate: { open: vi.fn() } }));

describe('TemplatesHeader', () => {
  const setup = (canCreate = true) => {
    vi.mocked(usePermissions).mockReturnValue(
      createPermissionsMock({ can: () => canCreate }),
    );
    return renderWithUI(<TemplatesHeader />);
  };

  setupTestLifecycle();

  test('opens the form for a new template', async () => {
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(UpsertTemplate.open).toHaveBeenCalledWith('add-template', {
      action: 'Add',
      item: { template_id: '' },
    });
  });

  test('hides the button without create permission', () => {
    setup(false);

    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
  });
});
