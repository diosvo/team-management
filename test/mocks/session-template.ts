import { RepeatUnit, SessionType } from '@/utils/enum';

import type { SessionTemplateWithDetails } from '@/types/training-session';

import { MOCK_TEAM } from './team';

export const MOCK_TEMPLATE: SessionTemplateWithDetails = {
  template_id: 'template-1',
  team_id: MOCK_TEAM.team_id,
  location_id: null,
  location: null,
  name: 'Monday team training',
  type: SessionType.TRAINING,
  repeat_every: 1,
  repeat_unit: RepeatUnit.WEEK,
  days_of_week: [1],
  start_time: '19:00:00',
  end_time: '21:00:00',
  is_active: true,
  created_at: new Date('2026-01-01'),
  updated_at: new Date('2026-01-01'),
};
