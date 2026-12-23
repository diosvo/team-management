import { renderWithUI, screen } from '@/test/utilities';

import ResendLink, { RESEND_EMAILS_URL } from './ResendLink';

describe('ResendLink', () => {
  test('opens the Resend email log in a new tab', () => {
    renderWithUI(<ResendLink />);

    const link = screen.getByRole('link', { name: 'Open in Resend' });

    expect(link).toHaveAttribute('href', RESEND_EMAILS_URL);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
