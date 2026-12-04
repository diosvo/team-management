import type { Conflict } from '@/lib/schedule';

import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import ConflictBadge from './ConflictBadge';

const LEAVE: Conflict = {
  code: 'players_on_leave',
  severity: 'warning',
  values: { count: 1, names: 'An' },
};
const NO_VENUE: Conflict = { code: 'no_venue', severity: 'warning' };

describe('ConflictBadge', () => {
  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = renderWithUI(<ConflictBadge conflicts={[LEAVE]} />);

    await expectNoA11yViolations(container);
  });

  test('reads clear without conflicts', () => {
    renderWithUI(<ConflictBadge conflicts={[]} />);

    expect(screen.getByText('Clear')).toBeInTheDocument();
  });

  test('names a single conflict by severity, and counts several', () => {
    const { unmount } = renderWithUI(<ConflictBadge conflicts={[LEAVE]} />);
    expect(screen.getByText('Warning')).toBeInTheDocument();
    unmount();

    renderWithUI(<ConflictBadge conflicts={[LEAVE, NO_VENUE]} />);
    expect(screen.getByText('2 warnings')).toBeInTheDocument();
  });

  test('explains on click without triggering the row behind it', async () => {
    const onRowClick = vi.fn();
    const { user } = renderWithUI(
      <div onClick={onRowClick}>
        <ConflictBadge conflicts={[LEAVE]} />
      </div>,
    );

    await user.click(screen.getByRole('button', { name: /show why/i }));
    await user.click(await screen.findByText('Why is this conflicting?'));

    expect(onRowClick).not.toHaveBeenCalled();
  });
});
