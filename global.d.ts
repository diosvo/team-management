type Nullable<T> = T | null;
type Nullish<T> = Nullable<T> | undefined;

/** What an async function resolves to. */
type AsyncReturn<T extends (...args: Array<never>) => unknown> = Awaited<
  ReturnType<T>
>;

type Selector<T> = {
  disabled?: boolean;
  selection: T;
  onSelectionChange: (selected: T) => void;
};
