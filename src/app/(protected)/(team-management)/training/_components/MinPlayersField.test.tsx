import { useForm } from 'react-hook-form';

import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import MinPlayersField from './MinPlayersField';

describe('MinPlayersField', () => {
  const Form = ({ min_players }: { min_players: Nullable<number> }) => {
    const { control, watch } = useForm<{
      min_players: Nullable<number | string>;
    }>({ defaultValues: { min_players } });
    return (
      <>
        <MinPlayersField control={control} />
        <output>{String(watch('min_players'))}</output>
      </>
    );
  };

  setupTestLifecycle();

  test('is empty without a threshold', () => {
    renderWithUI(<Form min_players={null} />);

    expect(screen.getByRole('spinbutton')).toHaveValue('');
  });

  test('writes the typed threshold to the form', async () => {
    const { user } = renderWithUI(<Form min_players={8} />);

    const input = screen.getByRole('spinbutton');
    expect(input).toHaveValue('8');
    await user.clear(input);
    await user.type(input, '12');

    expect(screen.getByRole('status')).toHaveTextContent('12');
  });
});
