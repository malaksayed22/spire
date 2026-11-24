import type { CellValue, TableRow } from '@/domain/types';

export type SortDirection = 'asc' | 'desc';

export type SortState = { columnKey: string; direction: SortDirection };

const sortKey = (cell: CellValue | undefined): string | number => {
  if (cell === undefined) return '';
  return typeof cell === 'object' ? cell.label : cell;
};

const compare = (a: string | number, b: string | number): number =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), undefined, { numeric: true });

export const sortRows = (rows: readonly TableRow[], sort: SortState | null): readonly TableRow[] => {
  if (!sort) return rows;
  const factor = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => factor * compare(sortKey(a.cells[sort.columnKey]), sortKey(b.cells[sort.columnKey])));
};

/** Pressing a header cycles ascending, descending, then back to the original order. */
export const nextSort = (current: SortState | null, columnKey: string): SortState | null => {
  if (current?.columnKey !== columnKey) return { columnKey, direction: 'asc' };
  return current.direction === 'asc' ? { columnKey, direction: 'desc' } : null;
};
