import { useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  enterDate,
  expectNoA11yViolations,
  getDateInput,
  renderWithUI,
  screen,
  waitFor,
  within,
} from '@/test/utilities';

import DateInput, { DateInputField, type DateInputProps } from './DateInput';

describe('DateInput', () => {
  const onChange = vi.fn();
  const onBlur = vi.fn();

  const Controlled = ({ value, ...props }: Partial<DateInputProps>) => {
    const [day, setDay] = useState(value ?? '');
    return (
      <DateInput
        label="Date"
        value={day}
        onChange={(next) => {
          onChange(next);
          setDay(next);
        }}
        onBlur={onBlur}
        {...props}
      />
    );
  };

  const setup = (props: Partial<DateInputProps> = {}, locale?: 'vi') =>
    renderWithUI(<Controlled {...props} />, { locale });

  const segment = (name: string) =>
    within(getDateInput('Date')).getByRole('spinbutton', { name });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('should be accessible', async () => {
    const { container } = setup({ value: '2026-01-05', clearable: true });

    await expectNoA11yViolations(container);
  });

  test('shows leading zeros in both languages', () => {
    setup({ value: '2026-01-05' });
    expect(getDateInput('Date')).toHaveTextContent('05/01/2026');
  });

  test('names the segments in Vietnamese', () => {
    setup({ value: '2026-01-05' }, 'vi');

    expect(getDateInput('Date')).toHaveTextContent('05/01/2026');
    expect(segment('Ngày')).toBeInTheDocument();
  });

  test('emits a pasted dd/mm/yyyy date as one ISO day', async () => {
    const { user } = setup();

    await enterDate(user, getDateInput('Date'), '1995-06-15');

    await waitFor(() =>
      expect(getDateInput('Date')).toHaveTextContent('15/06/1995'),
    );
    expect(onChange).toHaveBeenLastCalledWith('1995-06-15');
    expect(onBlur).toHaveBeenCalled();
  });

  test('restores the saved date when one segment is left empty', async () => {
    const { user } = setup({ value: '2026-01-05' });

    await user.click(segment('Day'));
    await user.keyboard('{Backspace}{Backspace}');
    expect(getDateInput('Date')).toHaveTextContent('dd/01/2026');
    await user.click(document.body);

    await waitFor(() =>
      expect(getDateInput('Date')).toHaveTextContent('05/01/2026'),
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  test('counts moving to the clear button as leaving the date', async () => {
    const { user } = setup({ value: '2026-01-05', clearable: true });

    await user.click(segment('Year'));
    await user.tab();

    expect(screen.getByRole('button', { name: 'Clear Date' })).toHaveFocus();
    expect(onBlur).toHaveBeenCalledOnce();
  });

  test('shows a clear button only for an optional date that is set', async () => {
    const { user } = setup({ value: '2026-01-05', clearable: true });

    await user.click(screen.getByRole('button', { name: 'Clear Date' }));

    expect(onChange).toHaveBeenCalledWith('');
    expect(getDateInput('Date')).toHaveTextContent('dd/mm/yyyy');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('has no clear button for a required date', () => {
    setup({ value: '2026-01-05' });

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('holds null in react-hook-form once cleared', async () => {
    const Form = () => {
      const { control, watch } = useForm<{ date: string | null }>({
        defaultValues: { date: '2026-01-05' },
      });
      return (
        <>
          <DateInputField
            clearable
            label="Date"
            control={control}
            name="date"
          />
          <output>{JSON.stringify(watch('date'))}</output>
        </>
      );
    };
    const { user } = renderWithUI(<Form />);

    await user.click(screen.getByRole('button', { name: 'Clear Date' }));

    expect(screen.getByRole('status')).toHaveTextContent('null');
  });
});
