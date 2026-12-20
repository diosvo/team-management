import { renderWithUI, screen } from '@/test/utilities';

import Loading from './loading';

describe('Loading', () => {
  test('mirrors the title-less header with the action placeholders', async () => {
    renderWithUI(await Loading());

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByText('Add').closest('.chakra-skeleton')).not.toBeNull();
  });
});
