import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import { AttendanceTrend } from './LazyCharts';

// Stub recharts to assert the lazy wiring, not the chart
vi.mock('./AttendanceTrend', () => ({
  default: () => <div data-testid="attendance-trend" />,
}));

describe('LazyCharts', () => {
  setupTestLifecycle();

  test('resolves AttendanceTrend to its chart', async () => {
    renderWithUI(<AttendanceTrend records={[]} />);

    expect(await screen.findByTestId('attendance-trend')).toBeInTheDocument();
  });
});
