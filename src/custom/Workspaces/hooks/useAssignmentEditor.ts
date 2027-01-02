import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssignmentSaveStatus } from '../types';

export function useAssignmentResult<
  R extends {
    status?: string;
    isError?: boolean;
    error?: unknown;
    requestId?: string;
    refetch?: () => unknown;
    startedTimeStamp?: number;
    data?: unknown;
    currentData?: unknown;
    isFetching?: boolean;
    originalArgs?: Record<string, unknown>;
  }
>(
  query: R,
  args: Record<string, unknown>,
  {
    retryPage,
    items,
    pageSize
  }: Pick<ReturnType<typeof useAssignmentPages>, 'retryPage' | 'items' | 'pageSize'>,
  restartedAt?: number
) {
  const matches =
    !query.originalArgs ||
    Object.keys({ ...args, ...query.originalArgs }).every(
      (key) => query.originalArgs?.[key] === args[key]
    );
  const observed = useRef<{ id: string; generation: number } | undefined>(undefined);
  useEffect(() => {
    if (
      restartedAt !== undefined &&
      matches &&
      query.status === 'pending' &&
      query.requestId &&
      (query.startedTimeStamp ?? 0) >= restartedAt
    ) {
      observed.current = { id: query.requestId, generation: restartedAt };
    }
  }, [matches, restartedAt, query.status, query.requestId, query.startedTimeStamp]);
  const tracked =
    restartedAt !== undefined &&
    !!query.originalArgs &&
    !!query.requestId &&
    typeof query.startedTimeStamp === 'number';
  const trackedFresh =
    tracked &&
    query.status === 'fulfilled' &&
    (query.startedTimeStamp! > restartedAt ||
      (observed.current?.generation === restartedAt && observed.current.id === query.requestId));
  const result = 'currentData' in query ? query.currentData : query.data;
  const dataOnlyKey =
    restartedAt !== undefined &&
    !query.error &&
    !query.isError &&
    !query.status &&
    !query.originalArgs &&
    !query.requestId
      ? JSON.stringify([restartedAt, args])
      : undefined;
  const waitingKey = useRef<string | undefined>(undefined);
  const waiting = query.isFetching || result === undefined;
  const dataOnlyFresh = !waiting && dataOnlyKey !== undefined && waitingKey.current === dataOnlyKey;
  useEffect(() => {
    waitingKey.current = waiting ? dataOnlyKey : undefined;
  }, [waiting, dataOnlyKey]);
  const fresh = trackedFresh || dataOnlyFresh;
  const replaced = useRef<{ id: string; generation: number } | undefined>(undefined);
  useEffect(() => {
    if (
      !tracked ||
      !matches ||
      query.isFetching ||
      !query.refetch ||
      (query.status !== 'fulfilled' && query.status !== 'rejected') ||
      query.startedTimeStamp! > restartedAt ||
      fresh ||
      (observed.current?.generation === restartedAt && observed.current.id === query.requestId) ||
      (replaced.current?.generation === restartedAt && replaced.current.id === query.requestId)
    )
      return;
    replaced.current = { id: query.requestId!, generation: restartedAt };
    query.refetch();
  }, [
    tracked,
    matches,
    query.isFetching,
    query.refetch,
    query.status,
    query.requestId,
    query.startedTimeStamp,
    restartedAt,
    fresh
  ]);
  const data = matches && !query.isFetching && (!tracked || fresh) ? result : undefined;
  const refreshing =
    matches && ((tracked && query.status === 'pending') || (dataOnlyKey !== undefined && waiting));
  const shortList = items.length < pageSize;
  const page = args.page;
  const retriedPages = useRef(new Map<number, number>());
  useEffect(() => {
    const refetch =
      tracked && matches && query.status === 'rejected' && !query.isFetching
        ? query.refetch
        : undefined;
    retryPage.current = shortList ? undefined : refetch;
    if (
      shortList &&
      typeof page === 'number' &&
      restartedAt !== undefined &&
      refetch &&
      retriedPages.current.get(page) !== restartedAt &&
      query.startedTimeStamp! >= restartedAt
    ) {
      retriedPages.current.set(page, restartedAt);
      refetch();
    }
  }, [
    shortList,
    page,
    restartedAt,
    query.startedTimeStamp,
    retryPage,
    tracked,
    matches,
    query.status,
    query.isFetching,
    query.refetch
  ]);
  return { data: data as R['data'] | R['currentData'] | undefined, fresh, refreshing };
}

// A cached result and its refresh are two versions of the same page, not two pages.
export function useAssignmentPages<T extends { id?: string }>(selectable?: (row: T) => boolean) {
  const pageSize = 25;
  const [state, setState] = useState({ page: 0, pages: [] as T[][], totalCount: Infinity });
  const { page, pages, totalCount } = state;
  const restartedAt = useRef<number | undefined>(undefined);
  const freshPrefixLength = useRef(0);
  const pending = useRef(new Map<string, boolean>());
  const rawItems = useMemo(() => pages.flat(), [pages]);

  const items = useMemo(
    () => (selectable ? rawItems.filter(selectable) : rawItems),
    [rawItems, selectable]
  );

  // Keep the totals while queries are paused during a save.
  const replace = (
    rows: T[],
    total: number | string,
    fresh: boolean,
    reconcile: (ids: Set<string>, complete: boolean) => void
  ) => {
    if (!fresh && pages[page] === rows && totalCount === Number(total)) return;
    const previousRows = pages.slice(0, page).flat();
    const seen = itemIds(previousRows);
    const conflict = rows.some(({ id }) => {
      if (id === undefined) return false;
      if (seen.has(id) || (!fresh && pending.current.get(id) === false)) return true;
      seen.add(id);
      return false;
    });
    const loaded = previousRows.length + rows.length;
    if (
      conflict ||
      (page > 0 && Number(total) !== totalCount) ||
      loaded > Number(total) ||
      (!fresh &&
        loaded === Number(total) &&
        Array.from(pending.current).some(([id, belongs]) => belongs && !seen.has(id)))
    ) {
      freshPrefixLength.current = 0;
      if (page > 0) restartedAt.current ??= Date.now();
      if (page > 0 || pages.length) {
        setState({ page: 0, pages: pages.slice(0, page > 0 ? 1 : 0), totalCount: Infinity });
      }
      return;
    }
    freshPrefixLength.current =
      fresh && freshPrefixLength.current >= page
        ? page + 1
        : Math.min(freshPrefixLength.current, page);
    if (fresh) {
      pending.current.clear();
      const complete = freshPrefixLength.current === page + 1 && loaded === Number(total);
      reconcile(complete ? seen : itemIds(rows), complete);
    }
    for (const [id, belongs] of pending.current) {
      if (belongs ? seen.has(id) : loaded === Number(total)) pending.current.delete(id);
    }
    setState((current) => {
      if (current.page !== page) return current;
      if (current.pages[page] === rows && current.totalCount === Number(total)) return current;
      const boundary = (page + 1) * pageSize;
      // A visible sentinel needs to be observed again even if RTK reused the same rows.
      const wasPageable = Number.isFinite(current.totalCount) && current.totalCount > boundary;
      const newlyPageable = !wasPageable && Number(total) > boundary;
      const next =
        current.pages.length === page + 1 && current.pages[page] === rows && !newlyPageable
          ? current.pages
          : [...current.pages.slice(0, page), rows];
      return { page, pages: next, totalCount: Number(total) };
    });
  };

  const retryPage = useRef<(() => unknown) | undefined>(undefined);
  const loadNext = () => {
    if (retryPage.current) {
      retryPage.current();
      return;
    }
    setState((current) =>
      current.pages[current.page] &&
      Number.isFinite(current.totalCount) &&
      (current.page + 1) * pageSize < current.totalCount
        ? { ...current, page: current.page + 1 }
        : current
    );
  };

  const clear = (writes?: Map<string, boolean>, assigned?: boolean) => {
    freshPrefixLength.current = 0;
    restartedAt.current = writes ? Date.now() : undefined;
    if (writes) {
      for (const [id, destination] of writes) pending.current.set(id, destination === assigned);
    } else pending.current.clear();
    setState((current) => ({
      page: 0,
      pages: writes?.size === 0 ? current.pages : [],
      totalCount: Infinity
    }));
  };

  return {
    page,
    pageSize,
    items,
    restartedAt: restartedAt.current,
    refetchOnMountOrArgChange: restartedAt.current !== undefined ? true : undefined,
    retryPage,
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
  attempted?: boolean;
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

    const next = new Map(moves);
    const writes = new Map<string, boolean>();
    results.forEach((result, index) => {
      const [id, move] = changes[index];
      if (result.status !== 'fulfilled') {
        next.set(id, { ...move, attempted: move.assigned });
        return;
      }
      writes.set(id, move.assigned);
      next.set(id, { ...move, saved: move.assigned, attempted: undefined });
    });
    setMoves(next);
    available.clear(writes, false);
    assigned.clear(writes, true);
    setSaveStatus('error');
  };

  const reconcile = (assignedSide: boolean) => (ids: Set<string>, complete: boolean) => {
    setMoves((previous) => {
      let next = previous;
      for (const [id, move] of previous) {
        if (move.attempted === undefined) continue;
        // Presence proves membership on either side. Absence only counts on a complete list.
        const present = ids.has(id);
        if (!present && !complete) continue;
        const isAssigned = present ? assignedSide : !assignedSide;
        if (next === previous) next = new Map(previous);
        next.set(id, { ...move, saved: isAssigned, attempted: undefined });
      }
      return next;
    });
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
        next.set(id, {
          ...moves.get(id),
          item,
          assigned,
          saved: moves.get(id)?.saved ?? !assigned
        });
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
    availablePage: { retryPage: available.retryPage, pageSize: available.pageSize, items: data },
    assignedPage: {
      retryPage: assigned.retryPage,
      pageSize: assigned.pageSize,
      items: assignedItems
    },
    reconcileAvailable: reconcile(false),
    reconcileAssigned: reconcile(true),
    skipQueries: !assignModal || saveStatus === 'saving',
    isActivityOccurred,
    getEditor: (refreshing: boolean) => {
      const waitingForUndo =
        refreshing &&
        Array.from(moves.values()).some(
          (move) => move.attempted !== undefined && move.attempted !== move.assigned
        );
      return {
        data,
        workspaceData: assignedItems,
        availableTotalCount: available.unloadedCount + data.length,
        assignedTotalCount: assigned.unloadedCount + assignedItems.length,
        assignModal,
        handleAssignModal,
        handleAssignModalClose,
        handleAssign: () => {
          if (!waitingForUndo) return handleAssign();
        },
        handleAssignData,
        handleAssignablePage: available.loadNext,
        handleAssignedPage: assigned.loadNext,
        assignedItems,
        disableTransferButton: waitingForUndo || saveStatus === 'saving' || !changes.length,
        saveStatus
      };
    }
  };
}
