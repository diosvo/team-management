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
    // Shared sender identity for all transactional emails.
    from: env.EMAIL_FROM || SANDBOX_FROM,
    ...(env.EMAIL_REPLY_TO && { replyTo: env.EMAIL_REPLY_TO }),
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
