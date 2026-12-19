import { type Dispatch, type SetStateAction, useRef, useState } from 'react';
import { isEqual } from 'es-toolkit/predicate';

/**
 * Local state mirroring an external value (usually a URL param).
 * - Resyncs when `external` changes from outside (stat card, back button, reset).
 * - Adjusts during render, not in an effect.
 *
 * @see https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
 */
export default function useSyncedState<T>(
  external: T,
): [T, Dispatch<SetStateAction<T>>] {
  const [local, setLocal] = useState<T>(external);
  const prev = useRef<T>(external);

  // Compare by value: rebuilt arrays don't resync
  if (!isEqual(prev.current, external)) {
    prev.current = external;
    setLocal(external);
  }

  return [local, setLocal];
}
