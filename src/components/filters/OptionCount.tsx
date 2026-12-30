import { Span } from '@chakra-ui/react';

/** Muted number of matching rows; nothing when the page doesn't count them. */
export default function OptionCount({ count }: { count?: number }) {
  if (count === undefined) return null;

  return (
    <>
      {/* Keeps "Edit 6" from being read as "Edit6" */}{' '}
      <Span textStyle="caption" color="fg.muted" fontWeight="normal">
        {count}
      </Span>
    </>
  );
}
