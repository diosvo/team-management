import { MOCK_ABSENCE_REASONS } from '@/test/mocks/analytics';
import { renderWithUI, screen } from '@/test/utilities';
import type { AbsenceReason } from '@/types/analytics';

import AbsenceReasonsBreakdown from './AbsenceReasonsBreakdown';

describe('AbsenceReasonsBreakdown', () => {
  const setup = (reasons: Array<AbsenceReason>) =>
    renderWithUI(<AbsenceReasonsBreakdown reasons={reasons} />);

  test('renders the title and description', () => {
    setup([]);

    expect(screen.getByText('Most Common Absence Reasons')).toBeInTheDocument();
    expect(
      screen.getByText('Top 5 reasons why players miss training'),
    ).toBeInTheDocument();
  });

  test('renders the empty state without reasons', () => {
    setup([]);

    expect(screen.getByText('No absence reasons records')).toBeInTheDocument();
  });

  test('lists each reason with its count, scaled to the top one', () => {
    setup([
      ...MOCK_ABSENCE_REASONS,
      { name: 'Unknown', count: 1, percentage: 20 },
    ]);

    expect(screen.getAllByRole('listitem')).toHaveLength(
      MOCK_ABSENCE_REASONS.length + 1,
    );
    for (const { name } of MOCK_ABSENCE_REASONS) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(
      screen
        .getAllByRole('progressbar')
        .map((bar) => bar.getAttribute('aria-valuenow')),
    ).toEqual(['50', '50', '50', '100', '50']);
  });
});
