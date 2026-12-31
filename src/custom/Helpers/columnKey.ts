/**
 * Returns the key used to look up a column's visibility. `name` is also the
 * data path, so columns that share it need their own `columnKey`.
 */
export const getColumnKey = (column: { name: string; columnKey?: string }): string =>
  column.columnKey ?? column.name;
