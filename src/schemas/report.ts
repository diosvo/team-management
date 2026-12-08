import { z } from 'zod';

import { SCHEDULED_INTERVALS } from '@/utils/constants';

export const EmailReportSchema = z.object({
  recipients: z.array(z.email()),
});

export type EmailReportSchemaValues = z.infer<typeof EmailReportSchema>;

/** What the client may send to email a report: the window and who gets it. */
export const SendReportEmailSchema = EmailReportSchema.extend({
  recipients: EmailReportSchema.shape.recipients.min(1).max(50),
  from: z.iso.date(),
  to: z.iso.date(),
});

export type SendReportEmailValues = z.infer<typeof SendReportEmailSchema>;

export const UpsertReportScheduleSchema = z.object({
  // The cadence is implied by the window (see SCHEDULED_INTERVAL_SELECTION).
  interval: z.enum(SCHEDULED_INTERVALS),
  recipients: z.array(z.email()).min(1, { message: 'recipientsRequired' }),
});

export type UpsertReportScheduleValues = z.infer<
  typeof UpsertReportScheduleSchema
>;
