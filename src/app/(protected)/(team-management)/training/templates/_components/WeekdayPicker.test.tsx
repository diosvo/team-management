import { renderWithUI, screen } from '@/test/utilities';

import WeekdayPicker from './WeekdayPicker';

describe('WeekdayPicker', () => {
  const renderPicker = (errorText?: string) =>
    renderWithUI(
      <WeekdayPicker
        legend="Repeat on"
        value={[1]}
        onChange={vi.fn()}
        invalid={!!errorText}
        errorText={errorText}
      />,
    );

  test('translates a validation key', () => {
    renderPicker('pickWeekday');

    expect(screen.getByText('Pick at least one day.')).toBeInTheDocument();
  });

  test('shows any other error as it is', () => {
    renderPicker('Something went wrong');

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });

  test('shows no error by default', () => {
    renderPicker();

    expect(
      screen.queryByText('Pick at least one day.'),
    ).not.toBeInTheDocument();
  });
});
