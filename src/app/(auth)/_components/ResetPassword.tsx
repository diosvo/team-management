import EmailLayout from '@/components/common/EmailLayout';

import PasswordLink from './PasswordLink';

type ResetPasswordProps = {
  name: string;
  url: string;
};

/** For members who already have a password. */
export default function ResetPassword({
  name,
  url,
}: ResetPasswordProps): string {
  return EmailLayout(
    `<p style="font-size: 18px; font-weight: 600; margin-top: 0; margin-bottom: 16px">
      Reset your password
    </p>
    <p style="font-size: 14px; margin-bottom: 16px">
      Hi <strong>${name}</strong>,
    </p>
    <p style="font-size: 14px; margin-bottom: 24px">
      We received a request to reset your Saigon Rovers password. If it wasn't you, ignore this email and your password stays the same.
    </p>

    ${PasswordLink({ prompt: 'Choose a new password to sign in again.', label: 'Reset password', url })}`,
  );
}
