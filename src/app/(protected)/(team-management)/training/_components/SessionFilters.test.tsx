import { thisYear } from '@/utils/datetime';
import { SessionStatus } from '@/utils/enum';

import usePermissions from '@/hooks/use-permissions';
import {
  createPermissionsMock,
  mockUseQueryStates,
  renderWithUI,
  setupTestLifecycle,
} from '@/test/utilities';

import SessionFilters from './SessionFilters';

// The generic Filters component is covered by its own tests; capture the props
// SessionFilters wires through to it.
const propsSpy = {
  filters: [] as Array<{
    key: string;
    label: string;
    control: { options?: Array<{ value: string }> };
  }>,
  values: undefined as unknown,
  defaults: undefined as unknown,
  onApply: (() => {}) as (values: Record<string, unknown>) => void,
};

vi.mock('@/hooks/use-permissions', () => ({ default: vi.fn() }));

vi.mock('@/components/filters/Filters', () => ({
  default: (props: typeof propsSpy) => {
    Object.assign(propsSpy, props);
    return <div>Filters</div>;
  },
}));

describe('SessionFilters', () => {
  const mockSetSearchParams = vi.fn();

  const setup = (values: Record<string, unknown> = {}, canEdit = true) => {
    vi.mocked(usePermissions).mockReturnValue(
      createPermissionsMock({ can: () => canEdit }),
    );
    mockUseQueryStates(
      {
        page: 1,
        q: '',
        status: [],
        ...thisYear(),
        ...values,
      },
      mockSetSearchParams,
    );

    return renderWithUI(<SessionFilters />);
  };

  setupTestLifecycle();

  test('provides the range, status and type filters', () => {
    setup();

    expect(propsSpy.filters).toMatchObject([
      { key: 'range', label: 'Time' },
      { key: 'status', label: 'Status' },
      { key: 'type', label: 'Type' },
    ]);
  });

  test('leaves the range to the week navigation in the calendar view', () => {
    setup({ view: 'calendar' });

    expect(propsSpy.filters.map(({ key }) => key)).toEqual(['status', 'type']);
  });

  test.each([
    [true, true],
    [false, false],
  ])('offers the draft status only to editors (%s)', (canEdit, offered) => {
    setup({}, canEdit);

    const status = propsSpy.filters.find(({ key }) => key === 'status')!;
    expect(
      status.control.options!.some(
        ({ value }) => value === SessionStatus.DRAFT,
      ),
    ).toBe(offered);
  });

  test('passes the committed values and defaults through', () => {
    setup({ status: [SessionStatus.COMPLETED] });

    expect(propsSpy.values).toMatchObject({
      status: [SessionStatus.COMPLETED],
    });
    expect(propsSpy.defaults).toMatchObject({
      status: [],
      ...thisYear(),
    });
  });

  test('resets to the first page when filters are applied', () => {
    setup();

    propsSpy.onApply({ status: [SessionStatus.SCHEDULED] });

    expect(mockSetSearchParams).toHaveBeenCalledWith({
      status: [SessionStatus.SCHEDULED],
      page: 1,
    });
  });
});
