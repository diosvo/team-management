import { renderWithUI, screen } from '@/test/utilities';

import SessionTemplatesLoading from './loading';

describe('SessionTemplatesLoading', () => {
  test('renders the page title', async () => {
    renderWithUI(await SessionTemplatesLoading());

    expect(
      screen.getByRole('heading', { name: /^Session Templates/ }),
    ).toBeInTheDocument();
  });
});
