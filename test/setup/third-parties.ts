vi.mock('resend', () => ({
  Resend: class {
    emails = { send: vi.fn() };
  },
}));

vi.mock('nuqs', async () => {
  const actual = await import('nuqs');
  return {
    ...actual,
    useQueryStates: vi.fn(),
  };
});

// One reference, so two `isNotNull` mocks still compare equal
const { mapWith } = vi.hoisted(() => ({ mapWith: vi.fn() }));

vi.mock('drizzle-orm', () => ({
  and: vi.fn((...args) => args),
  asc: vi.fn((field) => ({ field, direction: 'asc' })),
  avg: vi.fn((field) => ({ field, fn: 'avg' })),
  between: vi.fn((field, from, to) => ({ field, from, to, type: 'between' })),
  count: vi.fn(() => ({ fn: 'count' })),
  countDistinct: vi.fn((field) => ({ field, fn: 'countDistinct' })),
  desc: vi.fn((field) => ({ field, direction: 'desc' })),
  eq: vi.fn((field, value) => ({ field, value, type: 'eq' })),
  exists: vi.fn((query) => ({ query, type: 'exists' })),
  getTableColumns: vi.fn((table) => table),
  inArray: vi.fn((field, values) => ({ field, values, type: 'in' })),
  notInArray: vi.fn((field, values) => ({ field, values, type: 'notIn' })),
  isNull: vi.fn((field) => ({ field, type: 'isNull' })),
  isNotNull: vi.fn((field) => ({ field, type: 'isNotNull', mapWith })),
  like: vi.fn((field, value) => ({ field, value, type: 'like' })),
  notLike: vi.fn((field, value) => ({ field, value, type: 'notLike' })),
  max: vi.fn((field) => ({
    field,
    fn: 'max',
    as: vi.fn((alias) => ({ field, fn: 'max', alias })),
  })),
  gte: vi.fn((field, value) => ({ field, value, type: 'gte' })),
  lt: vi.fn((field, value) => ({ field, value, type: 'lt' })),
  lte: vi.fn((field, value) => ({ field, value, type: 'lte' })),
  ne: vi.fn((field, value) => ({ field, value, type: 'ne' })),
  or: vi.fn((...args) => args),
  relations: vi.fn((...args) => args),
  sql: vi.fn((strings, ...values) => {
    let result = '';
    strings.forEach((str: string, i: number) => {
      result += str + (values[i] !== undefined ? values[i] : '');
    });
    return {
      queryChunks: [result],
      mapWith: vi.fn(function (this: any, mapper: any) {
        return { ...this, mapper };
      }),
      as: vi.fn(function (this: any, alias: string) {
        return { ...this, alias };
      }),
    };
  }),
}));
