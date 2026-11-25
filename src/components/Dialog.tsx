'use client';

import { Dialog as ChakraDialog, Portal } from '@chakra-ui/react';

import { CloseButton } from '@/components/ui/close-button';

export type DialogShellProps = ChakraDialog.RootProps & {
  /** Rendered as `Dialog.Title` in a `Dialog.Header`; omit to lay out your own. */
  title?: React.ReactNode;
  /** Rendered inside `Dialog.Root`, outside the portal: wrap it in `Dialog.Trigger asChild`. */
  trigger?: React.ReactNode;
  /** Turns the positioner into a `<form>`, so footer buttons can be `type="submit"`. */
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  contentProps?: ChakraDialog.ContentProps &
    React.RefAttributes<HTMLDivElement>;
};

/**
 * The frame every dialog repeats: portal, backdrop, positioner, content, a
 * header with the title and a close button. Children go straight into
 * `Dialog.Content`, so compose them from `Dialog.Body` and `Dialog.Footer`.
 *
 * The close button comes last, so the first field gets the initial focus.
 */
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
      {title !== undefined && (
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
    <ChakraDialog.Root {...rest}>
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
