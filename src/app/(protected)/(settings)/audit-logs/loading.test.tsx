import { renderWithUI, screen } from '@/test/utilities';

import Loading from './loading';

describe('Loading', () => {
  test('holds the place of the sign-in history link in the header, with no title', async () => {
    renderWithUI(await Loading());

    expect(screen.getByText('Sign-in history')).toBeInTheDocument();
    expect(screen.queryByText('Audit Logs')).not.toBeInTheDocument();
  });
});
