import { MOCK_AUDIT_CHANGES, MOCK_AUDIT_LOG } from '@/test/mocks/audit';
import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
  within,
} from '@/test/utilities';

import AuditChanges from './AuditChanges';

describe('AuditChanges', () => {
  const setup = (
    props: Partial<React.ComponentProps<typeof AuditChanges>> = {},
  ) =>
    renderWithUI(
      <AuditChanges
        changes={MOCK_AUDIT_CHANGES}
        action={MOCK_AUDIT_LOG.action}
        recordId={MOCK_AUDIT_LOG.target_id}
        {...props}
      />,
    );

  const open = async (name: string) => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name }));
    return { user, dialog: await screen.findByRole('dialog') };
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('names the first three fields, and folds the rest into "+n"', () => {
    setup();

    ['note', 'venue', 'quantity'].forEach((name) =>
      expect(screen.getByRole('button', { name })).toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: '+1' })).toBeInTheDocument();
  });

  test('shows no "+n" for three fields or fewer', () => {
    setup({ changes: { venue: ['Court A', 'Court B'] } });

    expect(screen.queryByRole('button', { name: /^\+/ })).toBeNull();
  });

  test('compares every field, for the page and record, from a field', async () => {
    const { dialog } = await open('venue');

    expect(within(dialog).getByText('Changes')).toBeInTheDocument();
    expect(
      within(dialog).getByText(`Matches · ${MOCK_AUDIT_LOG.target_id}`),
    ).toBeInTheDocument();
    ['Field', 'Before', 'After'].forEach((header) =>
      expect(
        within(dialog).getByRole('columnheader', { name: header }),
      ).toBeInTheDocument(),
    );
    expect(within(dialog).getAllByRole('row')).toHaveLength(5);
    expect(within(dialog).getByText('acquired_date')).toBeInTheDocument();
  });

  test('shows the full field name, wrapping after each underscore', async () => {
    const { dialog } = await open('+1');

    const cell = within(dialog).getByTitle('acquired_date');
    expect(cell).toHaveTextContent(/^acquired_date$/);
    expect(cell.innerHTML).toBe('acquired_<wbr>date');
  });

  test('opens the comparison from "+n" too', async () => {
    const { dialog } = await open('+1');

    expect(within(dialog).getAllByRole('row')).toHaveLength(5);
  });

  test('highlights only the words a partial change touched', async () => {
    const { dialog } = await open('note');

    const row = within(dialog).getByText('note').closest('tr')!;
    const marked = [...row.querySelectorAll('p span')].map(
      (span) => span.textContent,
    );
    expect(marked).toEqual(['on', 'time', 'early']);
  });

  test('colors a whole change as one, and shows an empty side as ∅', async () => {
    const { dialog } = await open('venue');

    const row = within(dialog).getByText('venue').closest('tr')!;
    expect(within(row).getByText('Court A').querySelector('span')).toBeNull();
    expect(within(row).getByText('∅')).toBeInTheDocument();
  });

  test('highlights nothing for a create, named by its page alone', async () => {
    const { user } = setup({
      action: 'matches.create',
      recordId: null,
    });
    await user.click(screen.getByRole('button', { name: 'note' }));
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByText('Matches')).toBeInTheDocument();
    expect(dialog.querySelectorAll('td p span')).toHaveLength(0);
  });

  test('closes', async () => {
    const { user, dialog } = await open('venue');

    await user.click(within(dialog).getByRole('button', { name: /close/i }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });
});
