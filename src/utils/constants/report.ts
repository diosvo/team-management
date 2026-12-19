import type { Selection } from '@/types/common';

import { Interval } from '../enum';

/** Every schedule's timezone; keeps "the 1st at 8:00" local. */
export const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh';

/** Schedulable windows; "last month" sends on the 1st, "last year" on 1 January. */
export const SCHEDULED_INTERVAL_SELECTION: Selection<
  typeof Interval.LAST_MONTH | typeof Interval.LAST_YEAR
> = [
  { label: 'Monthly · last month, on the 1st', value: Interval.LAST_MONTH },
  { label: 'Yearly · last year, on 1 January', value: Interval.LAST_YEAR },
];

export const SCHEDULED_INTERVALS = SCHEDULED_INTERVAL_SELECTION.map(
  ({ value }) => value,
);
export type ScheduledInterval = (typeof SCHEDULED_INTERVALS)[number];

export const SCHEDULED_INTERVAL_LABEL = new Map<string, string>(
  SCHEDULED_INTERVAL_SELECTION.map(({ label, value }) => [value, label]),
);

/** Auth-gated endpoint that streams a stored report PDF from private file storage. */
export const reportDownloadUrl = (report_id: string) =>
  `/api/reports/download?id=${report_id}`;
