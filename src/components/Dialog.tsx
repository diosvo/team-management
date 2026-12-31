'use client';

import { Dialog as ChakraDialog, Portal } from '@chakra-ui/react';
import { isUndefined } from 'es-toolkit';

import { CloseButton } from '@/components/ui/close-button';

export type DialogShellProps = ChakraDialog.RootProps &
  Partial<{
    title: React.ReactNode;
    trigger: React.ReactNode;
    contentProps: ChakraDialog.ContentProps &
      React.RefAttributes<HTMLDivElement>;
    onSubmit: React.SubmitEventHandler<HTMLFormElement>;
  }>;

/** The shared dialog frame, with the close button after its content. */
function Shell({
  title,
  trigger,
  onSubmit,
  contentProps,
  children,
  ...rest
}: DialogShellProps) {
  const content = (
    <ChakraDialog.Content {...contentProps}>
      {!isUndefined(title) && (
        <ChakraDialog.Header>
          <ChakraDialog.Title>{title}</ChakraDialog.Title>
        </ChakraDialog.Header>
      )}
      {children}
      <ChakraDialog.CloseTrigger asChild>
        <CloseButton size="sm" />
      </ChakraDialog.CloseTrigger>
    </ChakraDialog.Content>
  );

  return (
    <ChakraDialog.Root lazyMount {...rest}>
      {trigger}
      <Portal>
        <ChakraDialog.Backdrop />
        {onSubmit ? (
          <ChakraDialog.Positioner asChild>
            <form onSubmit={onSubmit}>{content}</form>
          </ChakraDialog.Positioner>
        ) : (
          <ChakraDialog.Positioner>{content}</ChakraDialog.Positioner>
        )}
      </Portal>
    </ChakraDialog.Root>
  );
}

/** Chakra's dialog parts plus `Dialog.Shell`, from one import. */
export const Dialog = { ...ChakraDialog, Shell };
