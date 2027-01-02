import { useMemo, useRef, useState } from 'react';
import type { AssignmentSaveStatus } from '../types';

export function currentAssignmentData<R extends { data?: unknown; currentData?: unknown }>(
  query: R
): R['data'] | R['currentData'] {
  return 'currentData' in query ? query.currentData : query.data;
}

// A cached result and its refresh are two versions of the same page, not two pages.
export function useAssignmentPages<T>() {
  const [pages, setPages] = useState<T[][]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const items = useMemo(() => (pages.length === 1 ? pages[0] : pages.flat()), [pages]);

  // The editor skips queries during a save and after a failure, but still needs both totals.
  const replace = (page: number, rows: T[], total: number | string) => {
    setTotalCount(Number(total));
    setPages((previous) => {
      if (previous[page] === rows) return previous;
      const next = previous.slice();
      next[page] = rows;
      return next;
    });
  };

  const clear = () => {
    setPages([]);
    setTotalCount(0);
  };

  return { items, totalCount, replace, clear };
}

interface AssignmentEditorOptions<T> {
  workspaceData: T[];
  assign: (id: string) => Promise<unknown>;
  unassign: (id: string) => Promise<unknown>;
  reset: () => void;
}

const itemIds = (items: { id?: string }[]) => {
  const ids = new Set<string>();
  for (const item of items) {
    if (typeof item.id === 'string') ids.add(item.id);
  }
  return ids;
};

function getChanges(baseline: Set<string>, items: { id?: string }[]) {
  const selected = itemIds(items);
  const changes: { id: string; add: boolean }[] = [];
  for (const id of selected) {
    if (!baseline.has(id)) changes.push({ id, add: true });
  }
  for (const id of baseline) {
    if (!selected.has(id)) changes.push({ id, add: false });
  }
  return changes;
}

export default function useAssignmentEditor<T extends { id?: string }>({
  workspaceData,
  assign,
  unassign,
  reset
}: AssignmentEditorOptions<T>) {
  const [assignModal, setAssignModal] = useState(false);
  const [draft, setDraft] = useState<T[]>();
  const [saveStatus, setSaveStatus] = useState<AssignmentSaveStatus>('idle');
  const [savedIds, setSavedIds] = useState<Set<string>>();
  const saving = useRef(false);

  // Keep the transfer lists intact on partial failure. Only the baseline for the next Save changes.
  const baseline = useMemo(() => savedIds ?? itemIds(workspaceData), [savedIds, workspaceData]);
  const assignedItems = draft ?? workspaceData;
  const changes = useMemo(() => getChanges(baseline, assignedItems), [baseline, assignedItems]);

  const handleAssignModal = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setAssignModal(true);
  };

  const handleAssignModalClose = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (saving.current) return;
    setAssignModal(false);
    setDraft(undefined);
    setSavedIds(undefined);
    setSaveStatus('idle');
    reset();
  };

  const handleAssign = async () => {
    if (saving.current || !changes.length) return;

    saving.current = true;
    setSaveStatus('saving');
    const results = await Promise.allSettled(
      changes.map(async ({ id, add }) => (add ? assign(id) : unassign(id)))
    );
    saving.current = false;
    if (results.every((result) => result.status === 'fulfilled')) {
      handleAssignModalClose();
      return;
    }

    const committed = new Set(baseline);
    results.forEach((result, index) => {
      if (result.status !== 'fulfilled') return;
      const { id, add } = changes[index];
      if (add) committed.add(id);
      else committed.delete(id);
    });
    setSavedIds(committed);
    setSaveStatus('error');
  };

  const handleAssignData = (items: T[]) => {
    setDraft(items);
    if (saveStatus === 'error') setSaveStatus('idle');
  };

  return {
    skipQueries: !assignModal || saveStatus === 'saving' || savedIds !== undefined,
    isActivityOccurred: (items: T[]) => getChanges(baseline, items).length > 0,
    editor: {
      assignModal,
      handleAssignModal,
      handleAssignModalClose,
      handleAssign,
      handleAssignData,
      assignedItems,
      disableTransferButton: saveStatus === 'saving' || !changes.length,
      saveStatus
    }
  };
}
