/**
 * Shared wrapper for transactional emails: body slot and footer. Pass the section-specific markup as `children`.
 */
export default function EmailLayout(children: string): string {
  const year = new Date().getFullYear();

  return `
  <div style="max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 6px;">
    <div style="margin-top: 16px; margin-bottom: 32px">
      ${children}
    </div>

    <div style="color: #718096; font-size: 12px; text-align: center;">
      <p>&copy; ${year} Saigon Rovers Basketball Club</p>
    </div>
  </div>`;
}
