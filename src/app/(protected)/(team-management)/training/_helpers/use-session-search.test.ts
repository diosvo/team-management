import { MOCK_DRAFT_SESSION } from '@/test/mocks/training-sessions';
import { renderHook } from '@/test/utilities';

import useSessionSearch from './use-session-search';

describe('useSessionSearch', () => {
  const matches = (query: string, session = MOCK_DRAFT_SESSION) =>
    renderHook(() => useSessionSearch(query)).result.current(session);

  test('matches the venue, ignoring case', () => {
    const name = MOCK_DRAFT_SESSION.location!.name;

    expect(matches(name.toUpperCase())).toBe(true);
    expect(matches('nowhere')).toBe(false);
  });

  test('matches a session without a venue only when nothing is searched', () => {
    const session = { ...MOCK_DRAFT_SESSION, location: null };

    expect(matches('', session)).toBe(true);
    expect(matches('court', session)).toBe(false);
  });
});
