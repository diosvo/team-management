import type { ReactNode } from 'react';

import type { DateSelection } from '@/utils/datetime';

import type { Option } from '@/types/common';
import type { DateBounds } from '@/types/common';

export type FilterControl =
  // Inline; reads/writes `from`/`to`; `single` commits `from === to`
  | ({
      type: 'date-range';
      selection?: DateSelection;
      icon?: ReactNode; // replaces the trigger's calendar icon
    } & DateBounds)
  // panel / drawer, multi-select
  | ({
      type: 'checkbox-group';
      options: Array<Option<string>>;
    } & Partial<{
      chips: boolean; // short options, as chips
      searchPlaceholder: string; // adds a search box over grouped options
    }>);

export type FilterDef = {
  key: string;
  label: string;
  control: FilterControl;
};
