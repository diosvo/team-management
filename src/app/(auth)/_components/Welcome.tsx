import EmailLayout from '@/components/common/EmailLayout';

import PasswordLink from './PasswordLink';

type WelcomeProps = {
  name: string;
  url: string;
};

/** For members without a password yet. */
export default function Welcome({ name, url }: WelcomeProps): string {
  return EmailLayout(
    `<p style="font-size: 18px; font-weight: 600; margin-top: 0; margin-bottom: 16px">
      Welcome to Saigon Rovers
    </p>
    <p style="font-size: 14px; margin-bottom: 16px">
      Hi <strong>${name}</strong>,
    </p>
    <p style="font-size: 14px; margin-bottom: 8px">
      You've been added to Saigon Rovers Basketball Club. Once you're in, you can:
    </p>
    <ul style="font-size: 14px; margin-top: 0; margin-bottom: 24px; padding-left: 20px; list-style-type: disc;">
      <li style="margin-bottom: 4px">See upcoming trainings and matches</li>
      <li style="margin-bottom: 4px">Keep track of attendance and test results</li>
      <li>Find club documents, photos and videos</li>
    </ul>

    ${PasswordLink({ prompt: 'Create a password to get started.', label: 'Create password', url })}`,
  );
}
