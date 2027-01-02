import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssignmentSaveStatus } from '../types';

interface AssignmentPages<T> {
  items: T[];
  pageSize: number;
  rebuiltAt?: number;
  unloadedCount: number;
  clear: (writes?: Map<string, boolean>, assigned?: boolean, rejected?: string[]) => void;
  loadNext: () => void;
}

export function useAssignmentResult<
  R extends {
    status?: string;
    isError?: boolean;
    error?: unknown;
    requestId?: string;
    refetch?: () => unknown;
    startedTimeStamp?: number;
    /**
     * Data-only hosts can identify a fresh page with a fulfillment time (epoch ms)
     * newer than the cutoff. After Save, a tie also counts if the editor observed
     * the same page loading or its data being withheld before delivery.
     */
    fulfilledTimeStamp?: number;
    data?: unknown;
    currentData?: unknown;
    isFetching?: boolean;
    originalArgs?: Record<string, unknown>;
  }
>(
  query: R,
  args: Record<string, unknown>,
  {
    items,
    pageSize,
    rebuiltAt
  }: Pick<AssignmentPages<unknown>, 'items' | 'pageSize' | 'rebuiltAt'>,
  skip: boolean,
  restartedAt?: number
) {
  const matches =
    !query.originalArgs ||
    Object.keys({ ...args, ...query.originalArgs }).every(
      (key) => query.originalArgs?.[key] === args[key]
    );
  // A cached post-save page can predate a later conflict. Require a new RTK request
  // for the rebuild without moving the cutoff for data-only membership evidence.
  const requestCutoff = rebuiltAt ?? restartedAt;
  const observed = useRef<{ id: string; generation: number } | undefined>(undefined);
  useEffect(() => {
    if (
      requestCutoff !== undefined &&
      matches &&
      query.status === 'pending' &&
      query.requestId &&
      (query.startedTimeStamp ?? 0) >= requestCutoff
    ) {
      observed.current = { id: query.requestId, generation: requestCutoff };
    }
  }, [matches, requestCutoff, query.status, query.requestId, query.startedTimeStamp]);
  const tracked =
    requestCutoff !== undefined &&
    !!query.originalArgs &&
    !!query.requestId &&
    typeof query.startedTimeStamp === 'number';
  const currentRequest =
    tracked &&
    (query.startedTimeStamp! > requestCutoff ||
      (observed.current?.generation === requestCutoff && observed.current.id === query.requestId));
  const trackedFresh = currentRequest && query.status === 'fulfilled';
  const result = 'currentData' in query ? query.currentData : query.data;
  const readKey = skip ? undefined : JSON.stringify([args, restartedAt, rebuiltAt]);
  const hostReadError = !!query.error || !!query.isError;
  const dataOnlyPage =
    !query.status && !query.originalArgs && !query.requestId ? readKey : undefined;
  const dataOnlyKey = query.isFetching || !hostReadError ? dataOnlyPage : undefined;
  const lastError = useRef<{ key: string; timestamp: number; recovered: boolean } | undefined>(
    undefined
  );
  useEffect(() => {
    if (lastError.current?.key !== dataOnlyPage) lastError.current = undefined;
    const timestamp = query.fulfilledTimeStamp ?? lastError.current?.timestamp;
    if (dataOnlyPage !== undefined && hostReadError && timestamp !== undefined) {
      lastError.current = {
        key: dataOnlyPage,
        recovered: false,
        timestamp: Math.max(lastError.current?.timestamp ?? 0, timestamp)
      };
    }
  }, [dataOnlyPage, hostReadError, query.fulfilledTimeStamp]);
  const errorCutoff =
    lastError.current?.key === dataOnlyPage ? lastError.current?.timestamp : undefined;
  const waitingKey = useRef<string | undefined>(undefined);
  const waiting = query.isFetching || result === undefined;
  const deliveredAfterWait = dataOnlyKey !== undefined && waitingKey.current === dataOnlyKey;
  const deliveredAfter = (cutoff: number) =>
    query.fulfilledTimeStamp === undefined
      ? deliveredAfterWait
      : query.fulfilledTimeStamp > cutoff ||
        (restartedAt !== undefined && query.fulfilledTimeStamp === cutoff && deliveredAfterWait);
  const dataCutoff = restartedAt ?? rebuiltAt;
  useEffect(() => {
    waitingKey.current = waiting ? dataOnlyKey : undefined;
  }, [waiting, dataOnlyKey]);
  const [replacement, setReplacement] = useState<{
    key: typeof readKey;
    fulfilledTimeStamp?: number;
    read: PromiseLike<unknown> | 'rejected';
    retryingTimestampedRead: boolean;
  }>();
  const activeRead = replacement?.key === readKey ? replacement?.read : undefined;
  const readCutoff = (activeRead && replacement?.fulfilledTimeStamp) || 0;
  const currentDelivery = deliveredAfter(
    Math.max(readCutoff, errorCutoff ?? 0, dataOnlyPage === undefined ? 0 : (dataCutoff ?? 0))
  );
  const dataOnlyFresh =
    dataCutoff !== undefined && !waiting && dataOnlyKey !== undefined && currentDelivery;
  const fresh = trackedFresh || dataOnlyFresh;
  const awaitingDelivery =
    activeRead === 'rejected' ||
    (!!activeRead && replacement?.retryingTimestampedRead) ||
    (errorCutoff !== undefined && !lastError.current?.recovered);
  const newerDelivery =
    awaitingDelivery &&
    matches &&
    !waiting &&
    !hostReadError &&
    (query.status === undefined || query.status === 'fulfilled') &&
    (dataCutoff === undefined || fresh) &&
    currentDelivery;
  const replacing = !!activeRead && activeRead !== 'rejected';
  useEffect(() => {
    if (newerDelivery && lastError.current && lastError.current.key === readKey) {
      lastError.current.recovered = true;
    }
    if (replacement && (replacement.key !== readKey || newerDelivery)) {
      setReplacement(undefined);
    }
  }, [replacement, readKey, newerDelivery]);
  const refetch =
    query.refetch &&
    ((prefix = false) => {
      if (prefix && (trackedFresh || (dataOnlyFresh && deliveredAfterWait))) return;
      const read = query.refetch!() as PromiseLike<unknown> | undefined;
      const fulfilledTimeStamp =
        query.fulfilledTimeStamp === undefined
          ? activeRead && replacement?.fulfilledTimeStamp
          : Math.max(readCutoff, query.fulfilledTimeStamp);
      const retryingTimestampedRead =
        (activeRead === 'rejected' || hostReadError) &&
        !query.originalArgs &&
        !query.status &&
        !query.requestId &&
        fulfilledTimeStamp !== undefined;
      const attempt = { key: readKey, retryingTimestampedRead, fulfilledTimeStamp };
      if (typeof read?.then !== 'function') {
        if (retryingTimestampedRead) setReplacement({ ...attempt, read: 'rejected' });
        else if (replacement) setReplacement(undefined);
        return false;
      }
      const pending = { ...attempt, read };
      setReplacement(pending);
      read.then(
        () =>
          setReplacement((current) => {
            if (current !== pending) return current;
            return retryingTimestampedRead ? { ...pending, read: 'rejected' } : undefined;
          }),
        () =>
          setReplacement((current) =>
            current === pending ? { ...pending, read: 'rejected' } : current
          )
      );
      return true;
    });
  const replaced = useRef<{ id: string; generation: number } | undefined>(undefined);
  useEffect(() => {
    if (
      skip ||
      !tracked ||
      !matches ||
      query.isFetching ||
      !refetch ||
      (query.status !== 'fulfilled' && query.status !== 'rejected') ||
      currentRequest ||
      (replaced.current?.generation === requestCutoff && replaced.current.id === query.requestId)
    )
      return;
    replaced.current = { id: query.requestId!, generation: requestCutoff };
    refetch();
  }, [
    skip,
    tracked,
    matches,
    query.isFetching,
    refetch,
    query.status,
    query.requestId,
    requestCutoff,
    currentRequest
  ]);
  const failed =
    (awaitingDelivery && !newerDelivery) ||
    (errorCutoff !== undefined &&
      query.fulfilledTimeStamp !== undefined &&
      query.fulfilledTimeStamp < errorCutoff) ||
    query.status === 'rejected' ||
    hostReadError;
  const active = !skip && matches && !query.isFetching && query.status !== 'pending';
  const data = active && !failed && (!tracked || fresh) ? result : undefined;
  const retry = active && failed && !replacing ? refetch : undefined;
  const shortList = items.length < pageSize;
  const page = args.page;
  const retriedPages = useRef(new Map<number, number | undefined>());
  useEffect(() => {
    if (skip) {
      retriedPages.current.clear();
      return;
    }
    if (
      shortList &&
      typeof page === 'number' &&
      retry &&
      (!tracked || currentRequest) &&
      !(retriedPages.current.has(page) && retriedPages.current.get(page) === dataCutoff)
    ) {
      retriedPages.current.set(page, dataCutoff);
      retry();
    }
  }, [skip, shortList, page, dataCutoff, currentRequest, tracked, retry]);
  return {
    data: data as R['data'] | R['currentData'] | undefined,
    fresh,
    retry,
    refetch,
    replacing
  };
}

// A cached result and its refresh are two versions of the same page, not two pages.
export function useAssignmentPages<T extends { id?: string }>(selectable?: (row: T) => boolean) {
  const pageSize = 25;
  const [state, setState] = useState({
    page: 0,
    pages: [] as T[][],
    prefix: undefined as { totalCount: number; incomplete: boolean } | undefined,
    totalCount: Infinity,
    paused: false,
    incomplete: false
  });
  const { page, pages, totalCount } = state;
  const restartedAt = useRef<number | undefined>(undefined);
  const rebuiltAt = useRef<number | undefined>(undefined);
  const freshPrefixLength = useRef(0);
  const rebuilt = useRef<'unused' | 'prefix' | 'spent' | 'requested'>('unused');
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
    reconcile: (ids: Set<string>, complete: boolean) => void,
    replacing: boolean,
    refetch?: (prefix: boolean) => boolean | undefined
  ) => {
    if (rebuilt.current === 'prefix' && page === 0) {
      const pending = refetch?.(true);
      replacing = pending === true;
      rebuilt.current = pending === undefined ? 'spent' : 'requested';
    }
    if (
      state.paused === replacing &&
      !fresh &&
      pages[page] === rows &&
      totalCount === Number(total)
    )
      return;
    const count = Number(total);
    const seen = new Set<string>();
    let loaded = 0;
    for (let i = 0; i < page; i++) {
      loaded += pages[i].length;
      for (const { id } of pages[i]) {
        if (id !== undefined) seen.add(id);
      }
    }
    let unique: T[] | undefined;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.id !== undefined && seen.has(row.id)) {
        unique ??= rows.slice(0, i);
        continue;
      }
      if (row.id !== undefined) seen.add(row.id);
      unique?.push(row);
    }
    const accepted = unique ?? rows;
    loaded += accepted.length;
    const stale =
      !fresh &&
      Array.from(pending.current).some(([id, belongs]) =>
        belongs ? loaded === count && !seen.has(id) : seen.has(id)
      );
    const confirm = (verified: boolean) => {
      const ids = verified ? seen : itemIds(rows);
      for (const [id, belongs] of pending.current) {
        if (belongs ? ids.has(id) : verified && !ids.has(id)) pending.current.delete(id);
      }
      reconcile(ids, verified);
    };
    const conflict =
      !!unique ||
      (state.prefix !== undefined && count !== state.prefix.totalCount) ||
      loaded > count;
    // An unstable server order may repeat a boundary row even after a fresh prefix.
    // Rebuild once, then continue with unique rows without inferring absence.
    if ((stale || conflict) && rebuilt.current === 'unused' && (page > 0 || refetch)) {
      if (page > 0) {
        rebuilt.current = 'prefix';
        if (fresh) confirm(false);
        freshPrefixLength.current = 0;
        rebuiltAt.current = Date.now();
        setState({
          page: 0,
          pages: pages.slice(0, 1),
          prefix: undefined,
          totalCount: Infinity,
          paused: false,
          incomplete: false
        });
        return;
      }
      replacing = !!refetch?.(false);
      rebuilt.current = 'requested';
    }
    if (stale && page === 0 && loaded !== count && (rebuilt.current !== 'requested' || replacing)) {
      freshPrefixLength.current = 0;
      if (pages[page]) setState({ ...state, pages: pages.slice(0, page), totalCount: Infinity });
      return;
    }
    const incomplete = stale || conflict || !!state.prefix?.incomplete;
    const complete = !incomplete && loaded === count;
    if (fresh || pages[page] !== rows || totalCount !== count) {
      freshPrefixLength.current =
        fresh && freshPrefixLength.current >= page
          ? page + 1
          : Math.min(freshPrefixLength.current, page);
    }
    if (fresh) confirm(complete && freshPrefixLength.current === page + 1);
    setState((current) => {
      if (current.page !== page) return current;
      const previous = current.pages[page];
      if (
        current.totalCount === count &&
        current.paused === replacing &&
        current.incomplete === incomplete &&
        (previous === accepted ||
          (unique &&
            previous?.length === accepted.length &&
            previous.every((item, i) => item === accepted[i])))
      )
        return current;
      const boundary = (page + 1) * pageSize;
      // A visible sentinel needs to be observed again even if RTK reused the same rows.
      const wasPageable =
        !current.paused && Number.isFinite(current.totalCount) && current.totalCount > boundary;
      const newlyPageable = !wasPageable && !replacing && count > boundary;
      const next =
        current.pages.length === page + 1 && current.pages[page] === accepted && !newlyPageable
          ? current.pages
          : [...current.pages.slice(0, page), accepted];
      return { ...current, page, pages: next, totalCount: count, paused: replacing, incomplete };
    });
  };

  const waitForPrefix = () => {
    if (rebuilt.current === 'unused' || page !== 0) return;
    setState((current) =>
      current.page === 0 && !current.paused ? { ...current, paused: true } : current
    );
  };

  const loadNext = () => {
    setState((current) =>
      !current.paused &&
      current.pages[current.page] &&
      Number.isFinite(current.totalCount) &&
      (current.page + 1) * pageSize < current.totalCount
        ? {
            ...current,
            page: current.page + 1,
            prefix: { totalCount: current.totalCount, incomplete: current.incomplete }
          }
        : current
    );
  };

  const clear = (writes?: Map<string, boolean>, assigned?: boolean, rejected?: string[]) => {
    freshPrefixLength.current = 0;
    rebuilt.current = 'unused';
    rebuiltAt.current = undefined;
    restartedAt.current = writes ? Date.now() : undefined;
    if (writes) {
      for (const id of rejected ?? []) pending.current.delete(id);
      for (const [id, destination] of writes) pending.current.set(id, destination === assigned);
    } else pending.current.clear();
    setState((current) => ({
      page: 0,
      prefix: undefined,
      pages: writes?.size === 0 ? current.pages : [],
      totalCount: Infinity,
      paused: false,
      incomplete: false
    }));
  };

  return {
    page,
    pageSize,
    items,
    restartedAt: restartedAt.current,
    rebuiltAt: rebuiltAt.current,
    refetchOnMountOrArgChange:
      restartedAt.current !== undefined || rebuiltAt.current !== undefined ? true : undefined,
    unloadedCount: state.incomplete || state.paused ? Infinity : totalCount - rawItems.length,
    waitForPrefix,
    replace,
    clear,
    loadNext
  };
}

interface AssignmentEditorOptions<T extends { id?: string }> {
  available: AssignmentPages<T>;
  assigned: AssignmentPages<T>;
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
  if (!moves.size) return { rows: items, stale: false };
  // A fresh response on one side may have confirmed a lost write while the other
  // side still contains its old row. Hiding that row does not make the page complete.
  const present = new Set<string>();
  const rows = items.filter(({ id }) => {
    if (id === undefined || !moves.has(id)) return true;
    present.add(id);
    return false;
  });
  let stale = false;
  for (const [id, move] of moves) {
    if (present.has(id) !== (move.saved === assigned)) stale = true;
    if (move.assigned === assigned) rows.push(move.item);
  }
  return { rows, stale };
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

  const { rows: data, stale: staleAvailable } = useMemo(
    () => applyMoves(available.items, moves, false),
    [available.items, moves]
  );
  const { rows: assignedItems, stale: staleAssigned } = useMemo(
    () => applyMoves(assigned.items, moves, true),
    [assigned.items, moves]
  );
  // TransferList synchronizes its internal rows in an effect. When two pages arrive
  // back-to-back it can still report the previous props while the next ones render.
  const displayed = useRef(assignedItems);
  useEffect(() => {
    displayed.current = assignedItems;
  }, [assignedItems]);

  const { changes, unconfirmedUndo } = useMemo(() => {
    const changes: [string, Move<T>][] = [];
    let unconfirmedUndo = false;
    for (const [id, move] of moves) {
      if (move.attempted !== undefined && move.attempted !== move.assigned) unconfirmedUndo = true;
      if (move.assigned !== move.saved) changes.push([id, move]);
    }
    return { changes, unconfirmedUndo };
  }, [moves]);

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
    if (saving.current || unconfirmedUndo || !changes.length) return;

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
    const rejected: string[] = [];
    results.forEach((result, index) => {
      const [id, move] = changes[index];
      if (result.status !== 'fulfilled') {
        rejected.push(id);
        next.set(id, { ...move, attempted: move.assigned });
        return;
      }
      writes.set(id, move.assigned);
      next.set(id, { ...move, saved: move.assigned, attempted: undefined });
    });
    setMoves(next);
    available.clear(writes, false, rejected);
    assigned.clear(writes, true, rejected);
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
    availablePage: { pageSize: available.pageSize, items: data, rebuiltAt: available.rebuiltAt },
    assignedPage: {
      pageSize: assigned.pageSize,
      items: assignedItems,
      rebuiltAt: assigned.rebuiltAt
    },
    reconcileAvailable: reconcile(false),
    reconcileAssigned: reconcile(true),
    skipQueries: !assignModal || saveStatus === 'saving',
    isActivityOccurred,
    getEditor: (retryAvailable?: () => unknown, retryAssigned?: () => unknown) => {
      const retryLoad =
        retryAvailable || retryAssigned
          ? () => {
              retryAvailable?.();
              retryAssigned?.();
            }
          : undefined;
      return {
        data,
        workspaceData: assignedItems,
        availableTotalCount: staleAvailable ? Infinity : available.unloadedCount + data.length,
        assignedTotalCount: staleAssigned
          ? Infinity
          : assigned.unloadedCount + assignedItems.length,
        assignModal,
        handleAssignModal,
        handleAssignModalClose,
        handleAssign,
        unconfirmedUndo,
        retryLoad,
        handleAssignData,
        handleAssignablePage: available.loadNext,
        handleAssignedPage: assigned.loadNext,
        assignedItems,
        disableTransferButton: unconfirmedUndo || saveStatus === 'saving' || !changes.length,
        saveStatus
      };
    }
  };
}
