import { PlayerPosition, UserRole } from '@/utils/enum';

import type { User } from '@/drizzle/schema';
import {
  MOCK_COACH,
  MOCK_PLAYER,
  MOCK_USER,
  MOCK_USER_WITH_COACH,
  MOCK_USER_WITH_PLAYER,
} from '@/test/mocks/user';
import {
  enumFullText,
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import ProfileHeader from './ProfileHeader';

vi.mock('./AvatarUploader', () => ({
  default: () => <div data-testid="avatar" />,
}));

const PLAYER: User = {
  ...MOCK_USER_WITH_PLAYER,
  player: { ...MOCK_PLAYER, jersey_number: 7, is_captain: true },
};

describe('ProfileHeader', () => {
  setupTestLifecycle();

  const setup = (user: User = PLAYER, locale?: 'en' | 'vi') =>
    renderWithUI(<ProfileHeader user={user} />, { locale });

  const facts = () => screen.getByText(/ · |^#|Joined|Đã gắn bó/);

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('shows the avatar, name and captain badge', () => {
    setup();

    expect(screen.getByTestId('avatar')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: PLAYER.name }),
    ).toBeInTheDocument();
    expect(screen.getByText('Captain')).toBeInTheDocument();
  });

  test('joins jersey, full position and membership in one line', () => {
    setup();

    expect(facts()).toHaveTextContent(
      new RegExp(
        `^#7 · ${enumFullText('playerPosition', MOCK_PLAYER.position)} · Joined for .+ years?$`,
      ),
    );
  });

  test('leaves the jersey out when the player has none', () => {
    setup({ ...PLAYER, player: { ...PLAYER.player!, jersey_number: null } });

    expect(facts().textContent).not.toMatch(/^#/);
  });

  test('falls back to an unknown position', () => {
    setup({ ...PLAYER, player: { ...PLAYER.player!, position: null } });

    expect(facts()).toHaveTextContent(
      enumFullText('playerPosition', PlayerPosition.UNKNOWN),
    );
  });

  test('shows the coach position without a jersey or captain badge', () => {
    setup({ ...MOCK_USER_WITH_COACH, role: UserRole.COACH });

    expect(facts()).toHaveTextContent(
      new RegExp(
        `^${enumFullText('coachPosition', MOCK_COACH.position)} · Joined`,
      ),
    );
    expect(screen.queryByText('Captain')).not.toBeInTheDocument();
  });

  test('shows no facts line for an admin without a join date', () => {
    setup({ ...MOCK_USER, role: UserRole.SUPER_ADMIN, join_date: null });

    expect(screen.queryByText(/ · |^#|Joined/)).not.toBeInTheDocument();
  });

  test('follows the language toggle', () => {
    setup(PLAYER, 'vi');

    expect(screen.getByText('Đội trưởng')).toBeInTheDocument();
    expect(facts()).toHaveTextContent(/Đã gắn bó .+ năm$/);
  });
});
