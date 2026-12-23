import { renderWithUI, screen } from '@/test/utilities';

import Loading from './loading';

vi.mock('./_components/EmailPreview', () => ({
  default: () => <div data-testid="email-preview" />,
}));

describe('Loading', () => {
  test('renders the preview title, the Resend link and the samples', async () => {
    renderWithUI(await Loading());

    expect(screen.getByText('Email Preview')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open in Resend' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('email-preview')).toBeInTheDocument();
  });
});
