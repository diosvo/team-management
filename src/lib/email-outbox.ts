import { AsyncLocalStorage } from 'node:async_hooks';

import type { EmailProps } from '@/lib/resend';

/** Inside `run`, password emails are collected here for the caller to send. */
export const emailOutbox = new AsyncLocalStorage<Array<EmailProps>>();
