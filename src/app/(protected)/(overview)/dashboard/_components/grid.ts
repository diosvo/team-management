export const DASHBOARD_GRID = {
  templateColumns: {
    base: '1fr',
    md: 'repeat(3, minmax(0, 1fr))',
    lg: 'repeat(12, minmax(0, 1fr))',
  },
  gap: 6,
} as const;
