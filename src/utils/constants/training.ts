import type { Selection } from '@/types/common';

import { ALL } from './app';

import { SessionStatus, SessionType } from '../enum';

export const SELECTABLE_SESSION_STATUS = [
  SessionStatus.DRAFT,
  SessionStatus.SCHEDULED,
  SessionStatus.ACTIVE,
  SessionStatus.COMPLETED,
  SessionStatus.CANCELLED,
] as const;
export const SESSION_STATUS_SELECTION: Selection<string> = [
  {
    label: 'Draft',
    value: SessionStatus.DRAFT,
  },
  {
    label: 'Scheduled',
    value: SessionStatus.SCHEDULED,
  },
  {
    label: 'Active',
    value: SessionStatus.ACTIVE,
  },
  {
    label: 'Completed',
    value: SessionStatus.COMPLETED,
  },
  {
    label: 'Cancelled',
    value: SessionStatus.CANCELLED,
  },
];
export const SESSION_STATUS_VALUES = [ALL.value, ...SELECTABLE_SESSION_STATUS];

export const SELECTABLE_SESSION_TYPES = [
  SessionType.TRAINING,
  SessionType.MATCH_PREP,
  SessionType.FITNESS,
  SessionType.RECOVERY,
] as const;
export const SESSION_TYPE_SELECTION: Selection<string> = [
  {
    label: 'Training',
    value: SessionType.TRAINING,
  },
  {
    label: 'Match Prep',
    value: SessionType.MATCH_PREP,
  },
  {
    label: 'Fitness',
    value: SessionType.FITNESS,
  },
  {
    label: 'Recovery',
    value: SessionType.RECOVERY,
  },
];
export const TRAINING_VIEWS = ['list', 'calendar'] as const;
export type TrainingView = (typeof TRAINING_VIEWS)[number];
