import { isDeliverable } from '@/utils/email';

import auth from '@/lib/auth';

/** Where the emailed link lands; the page calls `authClient.resetPassword`. */
export const PASSWORD_SETUP_PATH = '/new-password';

/** Emails a set-password link, for invites and resets alike. */
export async function sendPasswordSetup(email: string) {
  if (!isDeliverable(email)) throw new Error('No deliverable email');
  await auth.api.requestPasswordReset({
    body: { email, redirectTo: PASSWORD_SETUP_PATH },
  });
}
