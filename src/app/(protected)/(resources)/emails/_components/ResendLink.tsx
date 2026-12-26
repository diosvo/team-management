import { useTranslations } from 'next-intl';
import { Button } from '@chakra-ui/react';
import { ExternalLink } from 'lucide-react';

/** Resend's log of every email the app sent. */
export const RESEND_EMAILS_URL = 'https://resend.com/emails';

/** Opens the sent-email log in the Resend dashboard, in a new tab. */
export default function ResendLink() {
  const t = useTranslations('emails');

  return (
    <Button asChild variant="outline">
      <a href={RESEND_EMAILS_URL} target="_blank" rel="noopener noreferrer">
        <ExternalLink />
        {t('openResend')}
      </a>
    </Button>
  );
}
