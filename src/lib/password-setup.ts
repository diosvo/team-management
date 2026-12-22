import { isDeliverable } from '@/utils/email';

import auth from '@/lib/auth';
import { emailOutbox } from '@/lib/email-outbox';
import { type EmailProps, sendEmail, sendEmails } from '@/lib/resend';

/** Where the emailed link lands; the page calls `authClient.resetPassword`. */
export const PASSWORD_SETUP_PATH = '/new-password';

/** Creates a set-password link and returns its email, not sent yet. */
async function createSetupEmail(email: string) {
  if (!isDeliverable(email)) throw new Error('No deliverable email');

  const outbox: Array<EmailProps> = [];
  await emailOutbox.run(outbox, () =>
    auth.api.requestPasswordReset({
      body: { email, redirectTo: PASSWORD_SETUP_PATH },
    }),
  );

  const [message] = outbox;
  if (!message) throw new Error('No link was created');
  return message;
}

/** Emails a set-password link, for invites and resets alike. */
export async function sendPasswordSetup(email: string) {
  await sendEmail(await createSetupEmail(email));
}

/**
 * Emails a set-password link to each address in one request; never throws.
 * @returns How many couldn't be sent.
 */
export async function sendPasswordSetups(emails: Array<string>) {
  const created = await Promise.allSettled(emails.map(createSetupEmail));
  const messages = created.flatMap((result) =>
    result.status === 'fulfilled' ? [result.value] : [],
  );
  const uncreated = emails.length - messages.length;
  if (messages.length === 0) return uncreated;

  try {
    return uncreated + (await sendEmails(messages));
  } catch (error) {
    console.error('Failed to send the invite emails', error);
    return emails.length;
  }
}
