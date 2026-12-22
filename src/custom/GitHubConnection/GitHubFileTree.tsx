import React from 'react';
import { Checkbox, CircularProgress, IconButton, Tooltip, Typography } from '../../base';
import {
  ArticleIcon,
  CheckCircleOutlineIcon,
  CheckIcon,
  ChevronRightIcon,
  ErrorOutlineIcon,
  FolderRoundedIcon
} from '../../icons';
import { useLoadMore } from './loadMore';
import {
  FileTreeEmpty,
  FileTreeList,
  FileTreeRow,
  FileTreeScroller,
  FileTreeStatus,
  VisuallyHidden
} from './style';

/** One file or directory of a scanned repository. */
export interface GitHubFileTreeNode {
  /** Stable identifier; the selection is a list of these. */
  id: string;
  /** File or directory name. Supported-extension matching runs against it. */
  label: string;
  type: 'file' | 'dir';
  children?: readonly GitHubFileTreeNode[] | null;
  /**
   * Outcome of an earlier import of this file, shown as a mark after its name
   * (Cloud's `importedDesigns` / `errorsInImport` context).
   */
  status?: 'imported' | 'error';
  /** Explains `status`, e.g. the import error. Shown in a tooltip and to screen readers. */
  statusMessage?: string;
}

export interface GitHubFileTreeProps {
  items: readonly GitHubFileTreeNode[];
  /** Ids of the selected files. Controlled: the host owns the selection. */
  selected: readonly string[];
  onSelectionChange: (selected: string[]) => void;
  /**
   * Show only files with these extensions (".yaml", ".tar.gz"), and only the
   * directories that contain one. Omit or pass `null` to show every file
   * (Cloud's "Show all file types").
   */
  supportedExtensions?: readonly string[] | null;
  /**
   * Allow one file at a time and no directory selection (Cloud's
   * snapshot design picker).
   */
  singleSelect?: boolean;
  /** Directories expanded on first render. */
  defaultExpanded?: readonly string[];
  /** A page of the scan is being fetched. */
  loading?: boolean;
  /**
   * More pages exist. `onLoadMore` is called when the tree is scrolled to its
   * end, or when it does not fill `maxHeight`, e.g. a page the filter emptied.
   */
  hasMore?: boolean;
  /** Fetch the next page. Not called while `loading` or once `hasMore` is false. */
  onLoadMore?: () => void;
  /** Overrides the message shown when there is no file to pick. */
  emptyMessage?: React.ReactNode;
  /** Height at which the tree scrolls. Defaults to Cloud's 18.75rem. */
  maxHeight?: number | string;
  /** Accessible name of the tree, e.g. the repository it lists. */
  'aria-label'?: string;
}

const hasSupportedExtension = (name: string, extensions: readonly string[]): boolean => {
  const lower = name.toLowerCase();
  return extensions.some((extension) => lower.endsWith(extension.toLowerCase()));
};

/** Drops files without a supported extension, then directories left with no file. */
const filterTree = (
  nodes: readonly GitHubFileTreeNode[],
  extensions: readonly string[] | null | undefined
): GitHubFileTreeNode[] => {
  if (!extensions || extensions.length === 0) return [...nodes];
  return nodes.flatMap((node) => {
    if (node.type === 'file') {
      return hasSupportedExtension(node.label, extensions) ? [node] : [];
    }
    const children = filterTree(node.children ?? [], extensions);
    return children.length > 0 ? [{ ...node, children }] : [];
  });
};

const descendantFileIds = (node: GitHubFileTreeNode): string[] =>
  node.type === 'file' ? [node.id] : (node.children ?? []).flatMap(descendantFileIds);

const STATUS_TEXT: Record<NonNullable<GitHubFileTreeNode['status']>, string> = {
  imported: 'Imported',
  error: 'Import failed'
};

interface FlatItem {
  node: GitHubFileTreeNode;
  parentId: string | null;
}

/** The nodes a tree shows, in reading order, descending only into expanded folders. */
const flattenVisible = (
  nodes: readonly GitHubFileTreeNode[],
  expanded: ReadonlySet<string>,
  parentId: string | null = null
): FlatItem[] =>
  nodes.flatMap((node) => [
    { node, parentId },
    ...(node.type === 'dir' && expanded.has(node.id)
      ? flattenVisible(node.children ?? [], expanded, node.id)
      : [])
  ]);

/**
 * The design file picker of the "Import Designs" and snapshot steps, extracted
 * from Meshery Cloud's `components/general/file-explorer.tsx` (`FileExplorer`):
 * a folder tree with a checkbox per file, a directory checkbox that selects
 * every file under it, an imported / failed mark per file, an extension
 * filter, and paging as the tree is scrolled.
 *
 * With `singleSelect` it is instead an ARIA tree (`role="tree"`): directories
 * are `treeitem`s carrying `aria-expanded`, files are `treeitem`s carrying
 * `aria-selected`, and no checkbox is drawn, because a checkbox announces an
 * independent choice and the picker holds one. One item is in the tab order
 * (roving tabindex); Up/Down, Home/End, Left/Right move and expand, and
 * Enter/Space select a file or toggle a directory. Choosing the selected file
 * again clears it.
 *
 * Purely presentational: the host scans the repository, pages the results in,
 * and owns the selection. The selection holds file ids only; a directory's
 * checkbox is derived from its files.
 */
export function GitHubFileTree({
  items,
  selected,
  onSelectionChange,
  supportedExtensions,
  singleSelect = false,
  defaultExpanded = [],
  loading = false,
  hasMore = false,
  onLoadMore,
  emptyMessage,
  maxHeight = '18.75rem',
  'aria-label': ariaLabel = 'Repository files'
}: GitHubFileTreeProps): JSX.Element {
  const instanceId = React.useId();
  const [expanded, setExpanded] = React.useState<ReadonlySet<string>>(
    () => new Set(defaultExpanded)
  );
  const visible = React.useMemo(
    () => filterTree(items, supportedExtensions),
    [items, supportedExtensions]
  );
  const selectedSet = React.useMemo(() => new Set(selected), [selected]);

  const toggleExpanded = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

  const toggleFile = (id: string) => {
    if (singleSelect) {
      onSelectionChange(selectedSet.has(id) ? [] : [id]);
      return;
    }
    onSelectionChange(
      selectedSet.has(id) ? selected.filter((each) => each !== id) : [...selected, id]
    );
  };

  const toggleDirectory = (fileIds: string[], allSelected: boolean) => {
    if (allSelected) {
      const removed = new Set(fileIds);
      onSelectionChange(selected.filter((each) => !removed.has(each)));
      return;
    }
    onSelectionChange([...selected, ...fileIds.filter((each) => !selectedSet.has(each))]);
  };

  const [activeId, setActiveId] = React.useState<string | null>(null);
  const itemRefs = React.useRef(new Map<string, HTMLLIElement>());
  const flat = React.useMemo(() => flattenVisible(visible, expanded), [visible, expanded]);
  // The one tab stop: the focused item, else the selected file, else the first item.
  const tabStopId = React.useMemo(() => {
    const present = (id: string | null) => id !== null && flat.some((item) => item.node.id === id);
    if (present(activeId)) return activeId;
    const chosen = selected.find((id) => present(id));
    return chosen ?? flat[0]?.node.id ?? null;
  }, [activeId, flat, selected]);

  const focusItem = (id: string) => {
    setActiveId(id);
    itemRefs.current.get(id)?.focus();
  };

  const onTreeKeyDown = (event: React.KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const index = flat.findIndex((item) => item.node.id === tabStopId);
    if (index < 0) return;
    const { node, parentId } = flat[index];
    const isOpen = node.type === 'dir' && expanded.has(node.id);
    let handled = true;
    switch (event.key) {
      case 'ArrowDown':
        if (index < flat.length - 1) focusItem(flat[index + 1].node.id);
        break;
      case 'ArrowUp':
        if (index > 0) focusItem(flat[index - 1].node.id);
        break;
      case 'Home':
        focusItem(flat[0].node.id);
        break;
      case 'End':
        focusItem(flat[flat.length - 1].node.id);
        break;
      case 'ArrowRight':
        if (node.type === 'dir') {
          if (!isOpen) toggleExpanded(node.id);
          else if (flat[index + 1]?.parentId === node.id) focusItem(flat[index + 1].node.id);
        }
        break;
      case 'ArrowLeft':
        if (isOpen) toggleExpanded(node.id);
        else if (parentId !== null) focusItem(parentId);
        break;
      case 'Enter':
      case ' ':
        if (node.type === 'file') toggleFile(node.id);
        else toggleExpanded(node.id);
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  };

  const paging = useLoadMore({ hasMore, loading, onLoadMore, contentKey: items.length });

  const renderStatus = (node: GitHubFileTreeNode) => {
    if (!node.status) return null;
    const text = node.statusMessage ?? STATUS_TEXT[node.status];
    const Icon = node.status === 'imported' ? CheckCircleOutlineIcon : ErrorOutlineIcon;
    return (
      <Tooltip title={text}>
        <FileTreeStatus status={node.status} data-testid="github-file-tree-status">
          <Icon width={16} height={16} fill="currentColor" aria-hidden />
          <VisuallyHidden>{`, ${text}`}</VisuallyHidden>
        </FileTreeStatus>
      </Tooltip>
    );
  };

  const renderTreeNode = (
    node: GitHubFileTreeNode,
    level: number,
    siblings: readonly GitHubFileTreeNode[],
    position: number
  ): React.ReactNode => {
    const isFile = node.type === 'file';
    const isExpanded = !isFile && expanded.has(node.id);
    const isSelected = isFile && selectedSet.has(node.id);
    const onActivate = () => {
      setActiveId(node.id);
      itemRefs.current.get(node.id)?.focus();
      if (isFile) toggleFile(node.id);
      else toggleExpanded(node.id);
    };
    return (
      <li
        key={node.id}
        role="treeitem"
        aria-level={level}
        aria-setsize={siblings.length}
        aria-posinset={position}
        aria-expanded={isFile ? undefined : isExpanded}
        aria-selected={isFile ? isSelected : undefined}
        tabIndex={node.id === tabStopId ? 0 : -1}
        ref={(element) => {
          if (element) itemRefs.current.set(node.id, element);
          else itemRefs.current.delete(node.id);
        }}
        onFocus={(event) => {
          if (event.target === event.currentTarget) setActiveId(node.id);
        }}
      >
        <FileTreeRow
          data-selected={isSelected || undefined}
          data-testid={`github-file-tree-item-${node.id}`}
          onClick={onActivate}
        >
          {isFile ? (
            <ArticleIcon width={18} height={18} fill="currentColor" aria-hidden />
          ) : (
            <>
              <ChevronRightIcon
                width={14}
                height={14}
                fill="currentColor"
                aria-hidden
                className={isExpanded ? 'chevron expanded' : 'chevron'}
              />
              <FolderRoundedIcon width={18} height={18} fill="currentColor" aria-hidden />
            </>
          )}
          <Typography
            variant="textB1Regular"
            component="span"
            className="label"
            sx={isFile ? undefined : { fontWeight: 600 }}
          >
            {node.label}
          </Typography>
          {isSelected && <CheckIcon width={16} height={16} fill="currentColor" aria-hidden />}
          {renderStatus(node)}
        </FileTreeRow>
        {isExpanded && (
          <FileTreeList role="group" nested>
            {(node.children ?? []).map((child, index, all) =>
              renderTreeNode(child, level + 1, all, index + 1)
            )}
          </FileTreeList>
        )}
      </li>
    );
  };

  const renderNode = (node: GitHubFileTreeNode): React.ReactNode => {
    if (node.type === 'file') {
      return (
        <li key={node.id}>
          <FileTreeRow component="label" data-testid={`github-file-tree-item-${node.id}`}>
            <Checkbox
              size="small"
              checked={selectedSet.has(node.id)}
              onChange={() => toggleFile(node.id)}
            />
            <ArticleIcon width={18} height={18} fill="currentColor" aria-hidden />
            <Typography variant="textB1Regular" component="span" className="label">
              {node.label}
            </Typography>
            {renderStatus(node)}
          </FileTreeRow>
        </li>
      );
    }

    const isExpanded = expanded.has(node.id);
    const fileIds = descendantFileIds(node);
    const selectedCount = fileIds.filter((id) => selectedSet.has(id)).length;
    const allSelected = fileIds.length > 0 && selectedCount === fileIds.length;
    const groupId = `github-file-tree-${instanceId}-group-${encodeURIComponent(node.id)}`;

    return (
      <li key={node.id}>
        <FileTreeRow data-testid={`github-file-tree-item-${node.id}`}>
          <IconButton
            size="small"
            aria-expanded={isExpanded}
            aria-controls={isExpanded ? groupId : undefined}
            aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${node.label}`}
            onClick={() => toggleExpanded(node.id)}
            className={isExpanded ? 'disclosure expanded' : 'disclosure'}
          >
            <ChevronRightIcon width={14} height={14} fill="currentColor" />
          </IconButton>
          {!singleSelect && (
            <Checkbox
              size="small"
              checked={allSelected}
              indeterminate={selectedCount > 0 && !allSelected}
              disabled={fileIds.length === 0}
              onChange={() => toggleDirectory(fileIds, allSelected)}
              slotProps={{ input: { 'aria-label': `Select every file in ${node.label}` } }}
            />
          )}
          <FolderRoundedIcon width={18} height={18} fill="currentColor" aria-hidden />
          <Typography
            variant="textB1Regular"
            component="span"
            className="label"
            sx={{ fontWeight: 600 }}
            onClick={() => toggleExpanded(node.id)}
          >
            {node.label}
          </Typography>
        </FileTreeRow>
        {isExpanded && (
          <FileTreeList id={groupId} nested>
            {(node.children ?? []).map(renderNode)}
          </FileTreeList>
        )}
      </li>
    );
  };

  const filteredOut = items.length > 0 && supportedExtensions && supportedExtensions.length > 0;
  const defaultEmpty = filteredOut
    ? `No files with ${supportedExtensions.join(', ')} found.`
    : 'No files found in this repository.';
  const isEmpty = visible.length === 0 && !loading && !hasMore;

  return (
    <FileTreeScroller
      ref={paging.ref}
      onScroll={paging.onScroll}
      sx={{ maxHeight }}
      data-testid="github-file-tree"
      aria-busy={loading || undefined}
    >
      {isEmpty ? (
        <FileTreeEmpty role="status">{emptyMessage ?? defaultEmpty}</FileTreeEmpty>
      ) : (
        <FileTreeList
          aria-label={ariaLabel}
          {...(singleSelect ? { role: 'tree', onKeyDown: onTreeKeyDown } : {})}
        >
          {singleSelect
            ? visible.map((node, index, all) => renderTreeNode(node, 1, all, index + 1))
            : visible.map(renderNode)}
        </FileTreeList>
      )}
      {loading && (
        <FileTreeEmpty role="status" aria-label="Loading more files" sx={{ border: 0 }}>
          <CircularProgress color="inherit" size={20} aria-hidden />
        </FileTreeEmpty>
      )}
    </FileTreeScroller>
  );
}

export default GitHubFileTree;
