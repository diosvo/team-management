import { expectNoA11yViolations, renderWithUI, screen } from '@/test/utilities';

import AppLink, { type AppLinkProps } from './AppLink';

describe('AppLink', () => {
  const setup = (props: Partial<AppLinkProps> = {}) =>
    renderWithUI(
      <AppLink href="/matches" {...props}>
        Matches
      </AppLink>,
    );

  const link = () => screen.getByRole('link', { name: 'Matches' });

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('renders one styled anchor in the same tab', () => {
    setup();

    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(link()).toHaveClass('chakra-link');
    expect(link()).toHaveAttribute('href', '/matches');
    expect(link()).not.toHaveAttribute('target');
  });

  test('has no dotted underline until hovered', () => {
    setup();

    expect(getComputedStyle(link()).textDecoration).not.toContain('dotted');
  });

  test('opens an external link in a new tab', () => {
    setup({ external: true });

    expect(link()).toHaveAttribute('target', '_blank');
    expect(link()).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('forwards click handlers', async () => {
    const onClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
    const { user } = setup({ onClick });

    await user.click(link());

    expect(onClick).toHaveBeenCalledOnce();
  });

  test('does not propagate the click to an ancestor row', async () => {
    const onRowClick = vi.fn();
    const { user } = renderWithUI(
      <div onClick={onRowClick}>
        <AppLink href="/matches">Matches</AppLink>
      </div>,
    );

    await user.click(link());

    expect(onRowClick).not.toHaveBeenCalled();
  });
});
