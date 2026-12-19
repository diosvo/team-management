export interface Option<T> {
  label: string;
  value: T;
  max?: number;
  description?: string;
  /** Heading this option sits under (checkbox filters) */
  group?: string;
}
export type Selection<T> = Array<Option<T>>;
