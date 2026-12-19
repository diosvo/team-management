import type { ReactElement, ReactNode } from 'react';

import { UserRole } from '@/utils/enum';

import { loadPerformanceFilters } from '@/lib/nuqs';

import { verifySession } from '@/actions/auth';
import { getUserProfile } from '@/actions/user';
import type { User } from '@/drizzle/schema';
import { MOCK_USER } from '@/test/mocks/user';

import ProfilePage, { generateMetadata } from './page';

vi.mock('@/actions/auth', () => ({ verifySession: vi.fn() }));
vi.mock('@/actions/user', () => ({ getUserProfile: vi.fn() }));
vi.mock('@/lib/nuqs', () => ({ loadPerformanceFilters: vi.fn() }));

vi.mock('../_components/ProfileHeader', () => ({ default: () => null }));
vi.mock('../_components/ProfileLayout', () => ({ default: () => null }));
vi.mock('../_components/ProfilePerformance', () => ({ default: () => null }));
vi.mock('../_components/ProfileTabs', () => ({ default: () => null }));

type Tabs = ReactElement<{ profile: ReactElement; performance: ReactNode }>;
type Performance = ReactElement<Record<string, unknown>>;

const RANGE = { from: '2026-01-01', to: '2026-12-31' };

describe('ProfilePage', () => {
  const setup = async ({
    targetUser = MOCK_USER as User,
    viewOnly = false,
    viewer = { id: 'admin-1', role: UserRole.SUPER_ADMIN, is_captain: false },
    searchParams,
  }: Partial<{
    targetUser: User;
    viewOnly: boolean;
    viewer: Nullable<{ id: string; role: UserRole; is_captain: boolean }>;
    searchParams: Promise<Record<string, string>>;
  }> = {}) => {
    vi.mocked(getUserProfile).mockResolvedValue({ targetUser, viewOnly });
    vi.mocked(verifySession).mockResolvedValue(
      (viewer ? { user: viewer } : null) as never,
    );

    const page = (await ProfilePage({
      params: Promise.resolve({ id: targetUser.id }),
      searchParams,
    })) as ReactElement<{ children: [ReactElement, Tabs] }>;
    const [header, tabs] = page.props.children;

    return { header, tabs, performance: tabs.props.performance };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(loadPerformanceFilters).mockResolvedValue({
      ...RANGE,
      tab: 'matches',
    } as never);
  });

  test('exposes page metadata', async () => {
    const metadata = await generateMetadata();

    expect(metadata.title).toBe('Profile');
    expect(metadata.description).toBe('View and edit your profile details.');
  });

  test('fetches the profile and passes it to the header and cards', async () => {
    const { header, tabs } = await setup({ viewOnly: true });

    expect(getUserProfile).toHaveBeenCalledWith(MOCK_USER.id);
    expect(header.props).toEqual({ user: MOCK_USER });
    expect(tabs.props.profile.props).toEqual({
      user: MOCK_USER,
      viewOnly: true,
    });
  });

  test('reads the filters from the search params', async () => {
    const searchParams = Promise.resolve({ tab: 'matches' });
    await setup({ searchParams });

    expect(loadPerformanceFilters).toHaveBeenCalledWith(searchParams);
  });

  test('gives an admin the player performance with their name', async () => {
    const { performance } = await setup();

    expect((performance as Performance).props).toEqual({
      target_id: MOCK_USER.id,
      range: RANGE,
      tab: 'matches',
      subject: MOCK_USER.name,
    });
  });

  test('gives a captain the player performance', async () => {
    const { performance } = await setup({
      viewer: { id: 'captain-1', role: UserRole.PLAYER, is_captain: true },
    });

    expect(performance).toBeTruthy();
  });

  test('calls the player "You" on their own profile', async () => {
    const { performance } = await setup({
      viewer: { id: MOCK_USER.id, role: UserRole.PLAYER, is_captain: false },
    });

    expect((performance as Performance).props.subject).toBe('You');
  });

  test.each([
    [
      'a teammate',
      { id: 'user-999', role: UserRole.PLAYER, is_captain: false },
      MOCK_USER,
    ],
    [
      'a coach',
      { id: 'coach-1', role: UserRole.COACH, is_captain: false },
      MOCK_USER,
    ],
    [
      'anyone on a non-player profile',
      { id: 'admin-1', role: UserRole.SUPER_ADMIN, is_captain: false },
      { ...MOCK_USER, role: UserRole.COACH },
    ],
    ['a missing session', null, MOCK_USER],
  ])('hides performance from %s', async (_, viewer, targetUser) => {
    const { performance } = await setup({ viewer, targetUser });

    expect(performance).toBe(false);
  });
});
