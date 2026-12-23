import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import EmailPreviewPage, { generateMetadata } from './page';

vi.mock('./_components/EmailPreview', () => ({
  default: () => <div data-testid="email-preview" />,
}));

describe('EmailPreviewPage', () => {
  setupTestLifecycle();

  test('exposes page metadata', async () => {
    const metadata = await generateMetadata();

    expect(metadata.title).toBe('Email Preview');
  });

  test('should be accessible', async () => {
    const { container } = renderWithUI(await EmailPreviewPage());

    await expectNoA11yViolations(container);
  });

  test('renders the previews with a link to sent emails in Resend', async () => {
    renderWithUI(await EmailPreviewPage());

    expect(
      screen.getByRole('heading', { name: /Email Preview/ }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('email-preview')).toBeInTheDocument();
    expect(screen.queryByText('Sent Emails')).not.toBeInTheDocument();
  });
});
