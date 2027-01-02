type PasswordLinkProps = {
  prompt: string;
  label: string;
  url: string;
};

/** The boxed button to `/new-password`, shared by the password emails. */
export default function PasswordLink({
  prompt,
  label,
  url,
}: PasswordLinkProps): string {
  return `<div style="width: 100%; border: 1px dashed #e2e8f0; border-radius: 6px; text-align: center; padding-top: 16px; padding-bottom: 16px;">
  <p style="font-size: 14px; margin-top: 0; margin-bottom: 8px">
    ${prompt}
  </p>
  <a
    href="${url}"
    style="display: inline-block; background-color: #8c271e; color: white; padding: 8px 16px; border-radius: 4px; font-size: 14px; text-decoration: none;"
  >
    ${label}
  </a>
  <p style="font-size: 12px; margin-top: 8px; margin-bottom: 0; color: #718096;">
    This link will be valid for 1 hour.
  </p>
</div>`;
}
