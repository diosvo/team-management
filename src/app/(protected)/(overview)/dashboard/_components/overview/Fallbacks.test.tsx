import { renderWithUI, screen } from '@/test/utilities';

import {
  ComingUpFallback,
  NextMatchFallback,
  OverviewFallback,
  TeamSummaryFallback,
} from './Fallbacks';

vi.mock('./QuickActions', () => ({ default: () => <div>QuickActions</div> }));

describe('overview fallbacks', () => {
  test('NextMatchFallback renders the real card as a placeholder', () => {
    renderWithUI(<NextMatchFallback />);

    expect(screen.getByText('Next Match')).toBeInTheDocument();
  });

  test('TeamSummaryFallback renders the four stats', () => {
    renderWithUI(<TeamSummaryFallback />);

    expect(screen.getByText('Active Players')).toBeInTheDocument();
    expect(screen.getByText('Win Rate')).toBeInTheDocument();
  });

  test('ComingUpFallback renders five sample events', () => {
    renderWithUI(<ComingUpFallback />);

    expect(screen.getByText('Coming Up')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
  });

  test('OverviewFallback renders every overview card', () => {
    renderWithUI(<OverviewFallback />);

    expect(screen.getByText('Next Match')).toBeInTheDocument();
    expect(screen.getByText('QuickActions')).toBeInTheDocument();
    expect(screen.getByText('Coming Up')).toBeInTheDocument();
  });
});
