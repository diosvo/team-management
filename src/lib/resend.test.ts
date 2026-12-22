import { sendEmail, sendEmails } from './resend';

const { send, sendBatch, env } = vi.hoisted(() => ({
  send: vi.fn(),
  sendBatch: vi.fn(),
  env: {
    RESEND_API_KEY: 'test-api-key',
    EMAIL_FROM: '',
    EMAIL_REPLY_TO: '',
  },
}));

vi.mock('resend', () => ({
  Resend: vi.fn(function () {
    return { emails: { send }, batch: { send: sendBatch } };
  }),
}));

vi.mock('@env', () => ({ default: env }));

describe('sendEmail', () => {
  const PAYLOAD = {
    to: 'player@example.com',
    subject: 'Welcome',
    html: '<p>Hello</p>',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('falls back to the sandbox sender', async () => {
    send.mockResolvedValue({ data: { id: 'email-id' }, error: null });

    await sendEmail(PAYLOAD);

    expect(send).toHaveBeenCalledWith({
      from: 'Acme <onboarding@resend.dev>',
      to: ['player@example.com'],
      subject: 'Welcome',
      html: '<p>Hello</p>',
    });
  });

  test('sends from the configured sender with a reply-to mailbox', async () => {
    send.mockResolvedValue({ data: { id: 'email-id' }, error: null });
    env.EMAIL_FROM = 'Club <club@example.com>';
    env.EMAIL_REPLY_TO = 'club@example.com';

    try {
      await sendEmail(PAYLOAD);
    } finally {
      env.EMAIL_FROM = '';
      env.EMAIL_REPLY_TO = '';
    }

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Club <club@example.com>',
        replyTo: 'club@example.com',
      }),
    );
  });

  test('supports multiple recipients', async () => {
    send.mockResolvedValue({ data: { id: 'email-id' }, error: null });
    const recipients = ['a@example.com', 'b@example.com'];

    await sendEmail({ ...PAYLOAD, to: recipients });

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: recipients }),
    );
  });

  test('skips placeholder addresses that can never receive mail', async () => {
    send.mockResolvedValue({ data: { id: 'email-id' }, error: null });

    await sendEmail({
      ...PAYLOAD,
      to: ['a@example.com', 'x@no-email.invalid'],
    });

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: ['a@example.com'] }),
    );
  });

  test('refuses to send when no recipient is deliverable', async () => {
    await expect(
      sendEmail({ ...PAYLOAD, to: 'x@no-email.invalid' }),
    ).rejects.toThrow('No deliverable recipients');
    expect(send).not.toHaveBeenCalled();
  });

  test('returns the Resend response', async () => {
    const response = { data: { id: 'email-id' }, error: null };
    send.mockResolvedValue(response);

    await expect(sendEmail(PAYLOAD)).resolves.toBe(response);
  });

  test('propagates errors from Resend', async () => {
    send.mockRejectedValue(new Error('network down'));

    await expect(sendEmail(PAYLOAD)).rejects.toThrow('network down');
  });

  test('throws with the error message when Resend returns an error', async () => {
    send.mockResolvedValue({
      data: null,
      error: { message: 'Invalid recipient' },
    });

    await expect(sendEmail(PAYLOAD)).rejects.toThrow('Invalid recipient');
  });
});

describe('sendEmails', () => {
  const EMAILS = ['a@example.com', 'b@example.com'].map((to) => ({
    to,
    subject: 'Welcome',
    html: `<p>${to}</p>`,
  }));

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('sends every email in one request', async () => {
    sendBatch.mockResolvedValue({ data: { data: [] }, error: null });

    await expect(sendEmails(EMAILS)).resolves.toBe(0);

    expect(sendBatch).toHaveBeenCalledExactlyOnceWith(
      EMAILS.map((email) => ({
        from: 'Acme <onboarding@resend.dev>',
        ...email,
      })),
      { batchValidation: 'permissive' },
    );
  });

  test('counts the emails Resend refused', async () => {
    sendBatch.mockResolvedValue({
      data: {
        data: [{ id: 'email-id' }],
        errors: [{ index: 1, message: 'Invalid `to`' }],
      },
      error: null,
    });

    await expect(sendEmails(EMAILS)).resolves.toBe(1);
  });

  test('throws when the whole request fails', async () => {
    sendBatch.mockResolvedValue({
      data: null,
      error: { message: 'Too many requests' },
    });

    await expect(sendEmails(EMAILS)).rejects.toThrow('Too many requests');
  });
});
