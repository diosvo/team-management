import EmailLayout from '@/components/common/EmailLayout';

type AccountLockedProps = {
  name: string;
  /** Minutes until sign-in works again. */
  minutes: number;
  /** The forgot-password page, for an owner who did not make these attempts. */
  url: string;
};

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** Sent to the owner when repeated failed sign-ins lock their account. */
export default function AccountLocked({
  name,
  minutes,
  url,
}: AccountLockedProps): string {
  return EmailLayout(
    `<p style="font-size: 14px; margin-bottom: 16px">
      Hi <strong>${escapeHtml(name)}</strong>,
    </p>
    <p style="font-size: 14px; margin-bottom: 16px">
      There were several failed attempts to sign in to your account, so we locked it for ${minutes} minutes. Sign-in works again after that.
    </p>
    <p style="font-size: 14px; margin-bottom: 24px">
      If this was not you, someone may be guessing your password. Change it to stay safe.
    </p>

    <div style="width: 100%; border: 1px dashed #e2e8f0; border-radius: 6px; text-align: center; padding-top: 16px; padding-bottom: 16px;">
      <a
        href="${url}"
        style="display: inline-block; background-color: #8c271e; color: white; padding: 8px 16px; border-radius: 4px; font-size: 14px; text-decoration: none;"
      >
        Change my password
      </a>
    </div>`,
  );
}
