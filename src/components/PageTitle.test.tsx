import { expectNoA11yViolations, renderWithUI, screen } from '@/test/utilities';

import PageTitle from './PageTitle';

describe('PageTitle', () => {
  const setup = (title: string) => {
    const component = renderWithUI(<PageTitle title={title} />);
    const container = component.container;

    return {
      container,
      heading: container.querySelector('h2'),
    };
  };

  test('should be accessible', async () => {
    const { container } = setup('Access');

    await expectNoA11yViolations(container);
  });

  test('renders the title correctly', () => {
    const { heading } = setup('Dashboard');

    expect(heading).toBeInTheDocument();
    expect(heading).toHaveClass('chakra-heading');
  });

  test('passes style props to the heading', () => {
    renderWithUI(<PageTitle title="Analytics" data-testid="title" />);

    expect(screen.getByTestId('title')).toHaveTextContent('Analytics');
  });
});
