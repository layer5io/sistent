import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssignmentSaveStatus } from '../types';

export function currentAssignmentData<
  R extends {
    data?: unknown;
    currentData?: unknown;
    isFetching?: boolean;
    originalArgs?: Record<string, unknown>;
  }
>(query: R, args: Record<string, unknown>): R['data'] | R['currentData'] | undefined {
  if (
    query.isFetching ||
    (query.originalArgs &&
      Object.keys({ ...args, ...query.originalArgs }).some(
        (key) => query.originalArgs?.[key] !== args[key]
      ))
  )
    return undefined;
  return 'currentData' in query ? query.currentData : query.data;
}

// A cached result and its refresh are two versions of the same page, not two pages.
export function useAssignmentPages<T extends { id?: string }>(selectable?: (row: T) => boolean) {
  const pageSize = 25;
  const [state, setState] = useState({ page: 0, pages: [] as T[][], totalCount: Infinity });
  const { page, pages, totalCount } = state;
  const confirmation = useRef<{ pending: Map<string, boolean>; assigned: boolean } | undefined>(
    undefined
  );
  const rawItems = useMemo(() => (pages.length === 1 ? pages[0] : pages.flat()), [pages]);

  const items = useMemo(
    () => (selectable ? rawItems.filter(selectable) : rawItems),
    [rawItems, selectable]
  );

  // Keep the totals while queries are paused during a save.
  const replace = (rows: T[], total: number | string) => {
    const guard = confirmation.current;
    const previousRows = pages.slice(0, page).flat();
    const seen = itemIds(previousRows);
    const conflict = rows.some(({ id }) => {
      if (id === undefined) return false;
      if (seen.has(id) || (guard?.pending.has(id) && guard.pending.get(id) !== guard.assigned))
        return true;
      seen.add(id);
      return false;
    });
    const loaded = previousRows.length + rows.length;
    if (
      conflict ||
      loaded > Number(total) ||
      (loaded === Number(total) &&
        guard &&
        Array.from(guard.pending).some(
          ([id, assigned]) => assigned === guard.assigned && !seen.has(id)
        ))
    ) {
      if (page > 0 || pages.length) {
        setState({ page: 0, pages: pages.slice(0, page > 0 ? 1 : 0), totalCount: Infinity });
      }
      return;
    }
    if (guard) {
      for (const [id, assigned] of guard.pending) {
        if (assigned === guard.assigned ? seen.has(id) : loaded === Number(total))
          guard.pending.delete(id);
      }
    }
    setState((current) => {
      if (current.page !== page) return current;
      if (current.pages[page] === rows && current.totalCount === Number(total)) return current;
      const next =
        current.pages[page] === rows ? current.pages : [...current.pages.slice(0, page), rows];
      return { page, pages: next, totalCount: Number(total) };
    });
  };

  const loadNext = () => {
    setState((current) =>
      current.pages[current.page] &&
      Number.isFinite(current.totalCount) &&
      (current.page + 1) * pageSize < current.totalCount
        ? { ...current, page: current.page + 1 }
        : current
    );
  };

  const clear = (guard?: typeof confirmation.current) => {
    confirmation.current = guard;
    setState({ page: 0, pages: [], totalCount: Infinity });
  };

  return {
    page,
    pageSize,
    items,
    unloadedCount: totalCount - rawItems.length,
    replace,
    clear,
    loadNext
  };
}

interface AssignmentEditorOptions<T extends { id?: string }> {
  available: ReturnType<typeof useAssignmentPages<T>>;
  assigned: ReturnType<typeof useAssignmentPages<T>>;
  assign: (id: string) => Promise<unknown>;
  unassign: (id: string) => Promise<unknown>;
}

const itemIds = (items: { id?: string }[]) => {
  const ids = new Set<string>();
  for (const item of items) {
    if (typeof item.id === 'string') ids.add(item.id);
  }
  return ids;
};

interface Move<T> {
  item: T;
  assigned: boolean;
  saved: boolean;
}

// A page can arrive on either side of a move, including a refresh after a partial save.
function applyMoves<T extends { id?: string }>(
  items: T[],
  moves: Map<string, Move<T>>,
  assigned: boolean
) {
  if (!moves.size) return items;
  const rows = items.filter((item) => item.id === undefined || !moves.has(item.id));
  for (const move of moves.values()) {
    if (move.assigned === assigned) rows.push(move.item);
  }
  return rows;
}

export default function useAssignmentEditor<T extends { id?: string }>({
  available,
  assigned,
  assign,
  unassign
}: AssignmentEditorOptions<T>) {
  const [assignModal, setAssignModal] = useState(false);
  const [moves, setMoves] = useState(() => new Map<string, Move<T>>());
  const [saveStatus, setSaveStatus] = useState<AssignmentSaveStatus>('idle');
  const pending = useRef(new Map<string, boolean>());
  const saving = useRef(false);

  const data = useMemo(() => applyMoves(available.items, moves, false), [available.items, moves]);
  const assignedItems = useMemo(
    () => applyMoves(assigned.items, moves, true),
    [assigned.items, moves]
  );
  // TransferList synchronizes its internal rows in an effect. When two pages arrive
  // back-to-back it can still report the previous props while the next ones render.
  const displayed = useRef(assignedItems);
  useEffect(() => {
    displayed.current = assignedItems;
  }, [assignedItems]);

  const changes = useMemo(
    () => Array.from(moves).filter(([, move]) => move.assigned !== move.saved),
    [moves]
  );

  const handleAssignModal = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setAssignModal(true);
  };

  const handleAssignModalClose = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (saving.current) return;
    setAssignModal(false);
    setMoves(new Map());
    setSaveStatus('idle');
    pending.current.clear();
    available.clear();
    assigned.clear();
  };

  const handleAssign = async () => {
    if (saving.current || !changes.length) return;

    saving.current = true;
    setSaveStatus('saving');
    const results = await Promise.allSettled(
      changes.map(async ([id, move]) => (move.assigned ? assign(id) : unassign(id)))
    );
    saving.current = false;
    if (results.every((result) => result.status === 'fulfilled')) {
      handleAssignModalClose();
      return;
    }

    if (results.some((result) => result.status === 'fulfilled')) {
      const next = new Map(moves);
      results.forEach((result, index) => {
        if (result.status !== 'fulfilled') return;
        const [id, move] = changes[index];
        pending.current.set(id, move.assigned);
        next.set(id, { ...move, saved: move.assigned });
      });
      setMoves(next);
      available.clear({ pending: pending.current, assigned: false });
      assigned.clear({ pending: pending.current, assigned: true });
    }
    setSaveStatus('error');
  };

  const handleAssignData = (items: T[]) => {
    if (!assignModal || saving.current || items === assignedItems || items === displayed.current) {
      return;
    }
    const before = itemIds(displayed.current);
    const after = itemIds(items);
    let next: Map<string, Move<T>> | undefined;
    const recordMoves = (rows: T[], other: Set<string>, assigned: boolean) => {
      for (const item of rows) {
        const { id } = item;
        if (typeof id !== 'string' || other.has(id)) continue;
        next ??= new Map(moves);
        // Moving an item back puts it at the end of the destination list.
        next.delete(id);
        next.set(id, { item, assigned, saved: moves.get(id)?.saved ?? !assigned });
      }
    };
    recordMoves(items, before, true);
    recordMoves(displayed.current, after, false);
    if (!next) return;
    setMoves(next);
    if (saveStatus === 'error') setSaveStatus('idle');
  };

  const isActivityOccurred = (items: T[]) => {
    const baseline = itemIds(assigned.items);
    for (const [id, move] of moves) {
      if (move.saved) baseline.add(id);
      else baseline.delete(id);
    }
    const selected = itemIds(items);
    if (selected.size !== baseline.size) return true;
    for (const id of selected) {
      if (!baseline.has(id)) return true;
    }
    return false;
  };

  return {
    skipQueries: !assignModal || saveStatus === 'saving',
    isActivityOccurred,
    editor: {
      data,
      workspaceData: assignedItems,
      availableTotalCount: available.unloadedCount + data.length,
      assignedTotalCount: assigned.unloadedCount + assignedItems.length,
      assignModal,
      handleAssignModal,
      handleAssignModalClose,
      handleAssign,
      handleAssignData,
      handleAssignablePage: available.loadNext,
      handleAssignedPage: assigned.loadNext,
      assignedItems,
      disableTransferButton: saveStatus === 'saving' || !changes.length,
      saveStatus
    }
  };
}
