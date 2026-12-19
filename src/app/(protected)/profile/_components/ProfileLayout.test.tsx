import type { User } from '@/drizzle/schema';
import { MOCK_USER } from '@/test/mocks/user';
import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import ProfileLayout from './ProfileLayout';

// Isolate the layout from its children; each child has its own test file.
vi.mock('./PersonalInfo', () => ({
  default: ({ user, viewOnly }: { user: User; viewOnly: boolean }) => (
    <div data-testid="personal-info">
      {user.name}:personal:{String(viewOnly)}
    </div>
  ),
}));

vi.mock('./TeamInfo', () => ({
  default: ({ user, viewOnly }: { user: User; viewOnly: boolean }) => (
    <div data-testid="team-info">
      {user.name}:team:{String(viewOnly)}
    </div>
  ),
}));

describe('ProfileLayout', () => {
  setupTestLifecycle();

  const setup = (viewOnly = false) =>
    renderWithUI(<ProfileLayout user={MOCK_USER} viewOnly={viewOnly} />);

  test('shows the Personal card before the Team card', () => {
    setup();

    const personal = screen.getByTestId('personal-info');
    const team = screen.getByTestId('team-info');
    expect(
      personal.compareDocumentPosition(team) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test.each([true, false])(
    'forwards the user and viewOnly=%s to both cards',
    (viewOnly) => {
      setup(viewOnly);

      expect(screen.getByTestId('personal-info')).toHaveTextContent(
        `${MOCK_USER.name}:personal:${viewOnly}`,
      );
      expect(screen.getByTestId('team-info')).toHaveTextContent(
        `${MOCK_USER.name}:team:${viewOnly}`,
      );
    },
  );
});
