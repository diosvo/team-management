import { Resend } from 'resend';

import env from '@env';
import { isDeliverable } from '@/utils/email';

export const resend = new Resend(env.RESEND_API_KEY);
/** Resend's sandbox sender: delivers only to the Resend account owner (RC, dev). */
const SANDBOX_FROM = 'Acme <onboarding@resend.dev>';

export interface EmailProps {
  to: string | Array<string>;
  subject: string;
  html: string;
  attachments?: Array<{
    content: string;
    filename: string;
  }>;
}

/** Who every transactional email comes from. */
const sender = () => ({
  from: env.EMAIL_FROM || SANDBOX_FROM,
  ...(env.EMAIL_REPLY_TO && { replyTo: env.EMAIL_REPLY_TO }),
});

export async function sendEmail({
  to,
  subject,
  html,
  attachments,
}: EmailProps) {
  // Placeholder (`.invalid`) addresses can never receive mail
  const recipients = [to].flat().filter(isDeliverable);
  if (recipients.length === 0) {
    throw new Error('No deliverable recipients');
  }

  const response = await resend.emails.send({
    ...sender(),
    to: recipients,
    subject,
    html,
    attachments,
  });

  if (response.error) {
    throw new Error(response.error.message);
  }

  return response;
}

/**
 * Sends up to 100 emails in one request; one bad address doesn't stop the rest.
 * - Takes deliverable recipients only, and no attachments (Resend's batch limit).
 * @returns How many emails Resend refused; throws when the whole request fails.
 */
export async function sendEmails(
  emails: Array<Omit<EmailProps, 'attachments'>>,
) {
  const { data, error } = await resend.batch.send(
    emails.map(({ to, subject, html }) => ({ ...sender(), to, subject, html })),
    { batchValidation: 'permissive' },
  );

  if (error) throw new Error(error.message);

  // Left out of the response when every email is accepted
  return data.errors?.length ?? 0;
}
