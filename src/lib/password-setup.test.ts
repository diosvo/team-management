import auth from '@/lib/auth';
import { emailOutbox } from '@/lib/email-outbox';
import { sendEmail, sendEmails } from '@/lib/resend';

import {
  PASSWORD_SETUP_PATH,
  sendPasswordSetup,
  sendPasswordSetups,
} from './password-setup';

vi.mock('@/lib/auth', () => ({
  default: { api: { requestPasswordReset: vi.fn() } },
}));

vi.mock('@/lib/resend', () => ({ sendEmail: vi.fn(), sendEmails: vi.fn() }));

const requestPasswordReset = vi.mocked(auth.api.requestPasswordReset);

const emailTo = (to: string) => ({ to, subject: 'Link', html: '<p>link</p>' });

beforeEach(() => {
  vi.clearAllMocks();
  // As lib/auth does: hand the email to the outbox around the call
  requestPasswordReset.mockImplementation((async ({
    body,
  }: {
    body: { email: string };
  }) => {
    await Promise.resolve();
    emailOutbox.getStore()?.push(emailTo(body.email));
  }) as never);
});

describe('sendPasswordSetup', () => {
  test('emails a reset link that lands on the new-password page', async () => {
    await sendPasswordSetup('linh@example.com');

    expect(requestPasswordReset).toHaveBeenCalledWith({
      body: { email: 'linh@example.com', redirectTo: '/new-password' },
    });
    expect(PASSWORD_SETUP_PATH).toBe('/new-password');
    expect(sendEmail).toHaveBeenCalledExactlyOnceWith(
      emailTo('linh@example.com'),
    );
  });

  test('never mails a placeholder address', async () => {
    await expect(sendPasswordSetup('x@no-email.invalid')).rejects.toThrow(
      'No deliverable email',
    );
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  test('fails when no link was created', async () => {
    requestPasswordReset.mockResolvedValueOnce({ status: true, message: '' });

    await expect(sendPasswordSetup('linh@example.com')).rejects.toThrow(
      'No link was created',
    );
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('lets a failed email reach the caller', async () => {
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error('smtp down'));

    await expect(sendPasswordSetup('linh@example.com')).rejects.toThrow(
      'smtp down',
    );
  });
});

describe('sendPasswordSetups', () => {
  const EMAILS = ['a@example.com', 'b@example.com', 'c@example.com'];

  test('sends every link in one request', async () => {
    vi.mocked(sendEmails).mockResolvedValueOnce(0);

    await expect(sendPasswordSetups(EMAILS)).resolves.toBe(0);

    expect(sendEmails).toHaveBeenCalledExactlyOnceWith(EMAILS.map(emailTo));
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('counts links not created and emails refused', async () => {
    requestPasswordReset.mockRejectedValueOnce(new Error('db down'));
    vi.mocked(sendEmails).mockResolvedValueOnce(1);

    await expect(sendPasswordSetups(EMAILS)).resolves.toBe(2);

    expect(sendEmails).toHaveBeenCalledWith(EMAILS.slice(1).map(emailTo));
  });

  test('counts every email when the request fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(sendEmails).mockRejectedValueOnce(new Error('smtp down'));

    await expect(sendPasswordSetups(EMAILS)).resolves.toBe(3);

    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  test('sends nothing when there is no link to send', async () => {
    await expect(sendPasswordSetups([])).resolves.toBe(0);
    await expect(sendPasswordSetups(['x@no-email.invalid'])).resolves.toBe(1);

    expect(sendEmails).not.toHaveBeenCalled();
  });
});
