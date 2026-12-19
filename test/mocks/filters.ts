import type { Option } from '@/types/common';

// Two-value checkbox-group options shared by the filter component tests.
export const MOCK_ACTIVE_OPTION: Option<string> = {
  label: 'Active',
  value: 'active',
};

export const MOCK_INACTIVE_OPTION: Option<string> = {
  label: 'Inactive',
  value: 'inactive',
};

export const MOCK_STATUS_OPTIONS = [MOCK_ACTIVE_OPTION, MOCK_INACTIVE_OPTION];

// Checkbox options under `group` headings, with one left ungrouped.
export const MOCK_GROUPED_OPTIONS: Array<Option<string>> = [
  { label: 'Create', value: 'account.create', group: 'Accounts' },
  { label: 'Remove', value: 'account.remove', group: 'Accounts' },
  { label: 'Matches: Remove', value: 'match.remove' },
];
