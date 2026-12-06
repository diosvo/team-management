import { Button } from '@chakra-ui/react';

import { renderWithUI, screen } from '@/test/utilities';

import { Dialog, type DialogShellProps } from './Dialog';

describe('Dialog.Shell', () => {
  const setup = (props: Partial<DialogShellProps> = {}) =>
    renderWithUI(
      <Dialog.Shell open {...props}>
        <Dialog.Body>Body text</Dialog.Body>
        <Dialog.Footer>
          <Button type="submit">Save</Button>
        </Dialog.Footer>
      </Dialog.Shell>,
    );

  test('renders the title, children and a close button', async () => {
    setup({ title: 'Edit team' });

    expect(
      await screen.findByRole('heading', { name: 'Edit team' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Body text')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  test('leaves the header to the children without a title', async () => {
    setup();

    expect(await screen.findByText('Body text')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  test('wraps the content in a form when onSubmit is given', async () => {
    const onSubmit = vi.fn((event: React.SubmitEvent) =>
      event.preventDefault(),
    );
    const { user } = setup({ title: 'Form', onSubmit });

    await user.click(await screen.findByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledOnce();
  });

  test('renders no form without onSubmit', async () => {
    setup({ title: 'Plain' });

    await screen.findByText('Body text');
    expect(document.querySelector('form')).not.toBeInTheDocument();
  });

  test('opens from the trigger and forwards content props', async () => {
    const { user } = renderWithUI(
      <Dialog.Shell
        title="Guide"
        contentProps={{ id: 'guide-content' }}
        trigger={
          <Dialog.Trigger asChild>
            <Button>Open</Button>
          </Dialog.Trigger>
        }
      >
        <Dialog.Body>Hidden until open</Dialog.Body>
      </Dialog.Shell>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open' }));

    expect(await screen.findByRole('dialog')).toHaveAttribute(
      'id',
      'guide-content',
    );
  });
});
