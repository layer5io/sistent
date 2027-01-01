import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { TransferList } from '../custom/TransferModal/TransferList';
import { ListItemType, TRANSFER_COMPONET } from '../custom/TransferModal/TransferList/TransferList';
import useDesignAssignment from '../custom/Workspaces/hooks/useDesignAssignment';
import { SistentThemeProvider } from '../theme';

const PROMETHEUS_LOGO = '/static/img/meshmodels/prometheus/color/prometheus-color.svg';
const GRAFANA_LOGO = 'data:image/svg+xml;charset=utf-8,%3Csvg%20id%3D%22grafana%22%2F%3E';

beforeAll(() => {
  window.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
});

const renderTransferList = (assignable: ListItemType[], assigned: ListItemType[]) =>
  render(
    <SistentThemeProvider>
      <TransferList
        name="Connections"
        assignableData={assignable}
        assignedData={() => {}}
        originalAssignedData={assigned}
        emptyStateIconLeft={<span />}
        emtyStateMessageLeft="No connections available"
        emptyStateIconRight={<span />}
        emtyStateMessageRight="No connections assigned"
        transferComponentType={TRANSFER_COMPONET.CHIP}
        assignablePage={() => {}}
        assignedPage={() => {}}
        originalLeftCount={assignable.length}
        originalRightCount={assigned.length}
        leftPermission
        rightPermission
      />
    </SistentThemeProvider>
  );

const A: ListItemType = { id: 1, name: 'env-a', kind: 'kubernetes' };
const B: ListItemType = { id: 2, name: 'env-b', kind: 'kubernetes' };
const C: ListItemType = { id: 3, name: 'env-c', kind: 'kubernetes' };
const D: ListItemType = { id: 4, name: 'env-d', kind: 'kubernetes' };
const E: ListItemType = { id: 5, name: 'env-e', kind: 'kubernetes' };

const pagedTransferList = (
  assignable: ListItemType[],
  assigned: ListItemType[],
  onAssigned: (data: ListItemType[]) => void
) => (
  <SistentThemeProvider>
    <TransferList
      name="Environments"
      assignableData={assignable}
      assignedData={onAssigned}
      originalAssignedData={assigned}
      emptyStateIconLeft={<span />}
      emtyStateMessageLeft="No environments available"
      emptyStateIconRight={<span />}
      emtyStateMessageRight="No environments assigned"
      transferComponentType={TRANSFER_COMPONET.OTHER}
      assignablePage={() => {}}
      assignedPage={() => {}}
      originalLeftCount={assignable.length}
      originalRightCount={2}
      leftPermission
      rightPermission
    />
  </SistentThemeProvider>
);

const moveRight = (label: string) => {
  fireEvent.click(screen.getByText(label));
  fireEvent.click(screen.getByLabelText('move selected right'));
};

const lastAssigned = (onAssigned: jest.Mock) =>
  (onAssigned.mock.calls[onAssigned.mock.calls.length - 1][0] as ListItemType[]).map(
    (item) => item.name
  );

const getChipIcon = (label: string) => {
  const chip = screen.getByText(label).closest('.MuiChip-root') as HTMLElement;
  return chip.querySelector('.MuiChip-icon') as Element;
};

describe('TransferList', () => {
  it('kindLogo', () => {
    renderTransferList(
      [{ id: 1, name: 'prometheus-local', kind: 'prometheus', kindLogo: PROMETHEUS_LOGO }],
      [{ id: 2, name: 'grafana-local', kind: 'grafana', kindLogo: GRAFANA_LOGO }]
    );

    const available = getChipIcon('prometheus-local');
    expect(available.tagName).toBe('IMG');
    expect(available.getAttribute('src')).toBe(PROMETHEUS_LOGO);

    const assigned = getChipIcon('grafana-local');
    expect(assigned.tagName).toBe('IMG');
    expect(assigned.getAttribute('src')).toBe(GRAFANA_LOGO);
  });

  it('kindLogo=undefined', () => {
    renderTransferList([{ id: 1, name: 'kind-cluster', kind: 'kubernetes' }], []);

    expect(getChipIcon('kind-cluster').tagName.toLowerCase()).toBe('svg');
  });

  it('onError', () => {
    renderTransferList(
      [{ id: 1, name: 'prometheus-local', kind: 'prometheus', kindLogo: '/missing.svg' }],
      []
    );

    fireEvent.error(getChipIcon('prometheus-local'));

    expect(getChipIcon('prometheus-local').tagName.toLowerCase()).toBe('svg');
  });

  it('does not repeat an assignment when the parent feeds it back', () => {
    const initial: ListItemType[] = [];
    const onAssigned = jest.fn();
    const { rerender } = render(pagedTransferList([A], initial, onAssigned));
    expect(onAssigned.mock.calls[0][0]).toBe(initial);

    moveRight('env-a');
    const updated = onAssigned.mock.calls[1][0];
    expect(updated).toEqual([A]);
    rerender(pagedTransferList([A], updated, onAssigned));
    expect(onAssigned).toHaveBeenCalledTimes(2);
  });

  it.each([
    { totalCount: 1, expected: 1 },
    { totalCount: 51, expected: 51 },
    { totalCount: undefined, expected: 1 }
  ])('keeps the design total ($totalCount) after a move', ({ totalCount, expected }) => {
    const available = { designs: [{ id: 'a' }, { id: 'b' }], totalCount: 2 };
    const workspace = { designs: [{ id: 'c' }], totalCount };
    const query = ({ filter }: { filter?: string }, { skip }: { skip: boolean }) => ({
      data: skip ? undefined : filter ? available : workspace
    });
    const { result } = renderHook(() =>
      useDesignAssignment({
        workspaceId: 'workspace',
        isDesignsVisible: true,
        useGetDesignsOfWorkspaceQuery: query,
        useAssignDesignToWorkspaceMutation: () => [],
        useUnassignDesignFromWorkspaceMutation: () => []
      })
    );

    act(() => result.current.handleAssignModal());
    act(() => {
      result.current.handleAssignData([...result.current.workspaceData, result.current.data[0]]);
    });
    expect(result.current.assignedItems).toHaveLength(2);
    expect(result.current.assignedTotalCount).toBe(expected);
  });

  it('keeps a move when the assigned list loads another page', () => {
    const onAssigned = jest.fn();
    const assignable = [A, B];
    const { rerender } = render(pagedTransferList(assignable, [C], onAssigned));

    moveRight('env-a');
    expect(lastAssigned(onAssigned)).toEqual(['env-c', 'env-a']);

    rerender(pagedTransferList(assignable, [C, D], onAssigned));

    expect(screen.getByText('Assigned Environments (3)')).toBeTruthy();
    expect(screen.getByText('Available Environments (1)')).toBeTruthy();
    expect(lastAssigned(onAssigned)).toEqual(['env-c', 'env-d', 'env-a']);
  });

  it('keeps a move when the assignable list loads another page', () => {
    const onAssigned = jest.fn();
    const assigned = [C];
    const { rerender } = render(pagedTransferList([A, B], assigned, onAssigned));

    moveRight('env-a');
    rerender(pagedTransferList([A, B, E], assigned, onAssigned));

    expect(screen.getAllByText('env-a')).toHaveLength(1);
    expect(screen.getByText('Available Environments (2)')).toBeTruthy();
    expect(screen.getByText('Assigned Environments (2)')).toBeTruthy();
    expect(lastAssigned(onAssigned)).toEqual(['env-c', 'env-a']);
    expect(screen.getByLabelText('move all right').hasAttribute('disabled')).toBe(false);
    expect(screen.getByLabelText('move all left').hasAttribute('disabled')).toBe(true);

    rerender(pagedTransferList([A, B, E], [C, D], onAssigned));
    expect(screen.getByLabelText('move all left').hasAttribute('disabled')).toBe(false);
  });

  it('appends returning items in move order for selected and bulk transfers', () => {
    const onAssigned = jest.fn();
    render(pagedTransferList([A, B], [C, D], onAssigned));

    fireEvent.click(screen.getByText('env-c'));
    fireEvent.click(screen.getByLabelText('move selected left'));
    moveRight('env-a');
    moveRight('env-c');
    expect(lastAssigned(onAssigned)).toEqual(['env-d', 'env-a', 'env-c']);

    fireEvent.click(screen.getByLabelText('move all left'));
    expect(lastAssigned(onAssigned)).toEqual([]);
    fireEvent.click(screen.getByLabelText('move all right'));
    expect(lastAssigned(onAssigned)).toEqual(['env-b', 'env-d', 'env-a', 'env-c']);
  });
});
