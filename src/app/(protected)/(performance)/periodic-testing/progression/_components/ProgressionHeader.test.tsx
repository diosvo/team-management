import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import ProgressionHeader from './ProgressionHeader';

describe('ProgressionHeader', () => {
  const setup = () => renderWithUI(<ProgressionHeader />);

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('links back to the results', () => {
    setup();

    expect(screen.getByText('Performance Progression')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /results/i })).toHaveAttribute(
      'href',
      '/periodic-testing',
    );
  });
});
