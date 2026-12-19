import { AUDIT_SUBJECT_PAGE } from '@/utils/constants';
import type { AuditSubject } from '@/utils/enum';

import type { Selection } from '@/types/common';

export type ActionLabels = {
  /** Page name for a `shell.nav` key */
  page: (key: string) => string;
  /** Part of a page, _e.g.,_ `report_schedule` → Schedule */
  subject: (prefix: string) => string;
  /** _e.g.,_ `role_change` → Role change */
  verb: (verb: string) => string;
};

/** `report_schedule.toggle` → `['report_schedule', 'toggle']` */
export const splitAction = (action: string): [string, string] => {
  const dot = action.indexOf('.');
  return dot < 0 ? [action, ''] : [action.slice(0, dot), action.slice(dot + 1)];
};

/**
 * An action in plain words: its page, and what was done there.
 * @example describeAction('report_schedule.toggle', labels);
 * // { page: 'Reports', label: 'Schedule: Turn On/Off' }
 */
export function describeAction(action: string, labels: ActionLabels) {
  const [prefix, rest] = splitAction(action);
  const subject = Object.hasOwn(AUDIT_SUBJECT_PAGE, prefix);
  const page = labels.page(
    subject ? AUDIT_SUBJECT_PAGE[prefix as AuditSubject] : prefix,
  );
  // Denied attempts join their actions: `edit+delete`
  const verbs = rest.split('+').filter(Boolean).map(labels.verb).join(' + ');
  const label = subject ? `${labels.subject(prefix)}: ${verbs}` : verbs || page;
  return { page, label };
}

/**
 * Action filter options under their page, even a page with a single action:
 * `report.run` and `report_schedule.toggle` sit under Reports as "Run" and
 * "Schedule: Turn On/Off".
 */
export function actionOptions(
  actions: Array<string>,
  labels: ActionLabels,
): Selection<string> {
  return [...new Set(actions)]
    .map((action) => ({ value: action, ...describeAction(action, labels) }))
    .sort(
      (a, b) => a.page.localeCompare(b.page) || a.label.localeCompare(b.label),
    )
    .map(({ value, page, label }) => ({ value, label, group: page }));
}
