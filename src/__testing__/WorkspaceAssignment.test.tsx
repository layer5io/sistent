import { ApiProvider, createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentType, PropsWithChildren } from 'react';
import AssignmentModal from '../custom/Workspaces/AssignmentModal';
import useDesignAssignment from '../custom/Workspaces/hooks/useDesignAssignment';
import useEnvironmentAssignment from '../custom/Workspaces/hooks/useEnvironmentAssignment';
import useTeamAssignment from '../custom/Workspaces/hooks/useTeamAssignment';
import useViewAssignment from '../custom/Workspaces/hooks/useViewsAssignment';
import { SistentThemeProvider } from '../theme';

const originalObserver = window.IntersectionObserver;
const visibleSentinels = new WeakSet<Element>();
const intersections = new Map<Element, () => void>();
beforeAll(() => {
  window.IntersectionObserver = class {
    constructor(private callback: (entries: IntersectionObserverEntry[]) => void) {}
    observe(target: Element) {
      intersections.set(target, () =>
        this.callback([{ target, isIntersecting: true } as IntersectionObserverEntry])
      );
      if (visibleSentinels.has(target)) intersections.get(target)!();
    }
    unobserve(target: Element) {
      intersections.delete(target);
    }
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
});
afterAll(() => {
  window.IntersectionObserver = originalObserver;
});

const workspaceId = 'workspace';
const available = { id: 'new', name: 'New item' };
const existing = { id: 'old', name: 'Existing item' };

function renderAssignment(
  kind: 'design' | 'view' | 'team' | 'environment',
  availableItems = [available],
  queryOverride?: (
    args: { filter?: string; page: number },
    options: { skip: boolean; refetchOnMountOrArgChange?: boolean }
  ) => unknown,
  wrapper?: ComponentType<PropsWithChildren<object>>
) {
  const left = { [`${kind}s`]: availableItems, totalCount: availableItems.length };
  const right = { [`${kind}s`]: [existing], totalCount: 1 };
  const query =
    queryOverride ?? (({ filter }: { filter?: string }) => ({ data: filter ? left : right }));
  const assign = jest.fn();
  const unassign = jest.fn();
  const useAssignment = {
    design: () =>
      useDesignAssignment({
        workspaceId,
        isDesignsVisible: true,
        useGetDesignsOfWorkspaceQuery: query,
        useAssignDesignToWorkspaceMutation: () => [assign],
        useUnassignDesignFromWorkspaceMutation: () => [unassign]
      }),
    view: () =>
      useViewAssignment({
        workspaceId,
        isViewsVisible: true,
        useGetViewsOfWorkspaceQuery: query,
        useAssignViewToWorkspaceMutation: () => [assign],
        useUnassignViewFromWorkspaceMutation: () => [unassign]
      }),
    team: () =>
      useTeamAssignment({
        workspaceId,
        isTeamsVisible: true,
        useGetTeamsOfWorkspaceQuery: query,
        useAssignTeamToWorkspaceMutation: () => [assign],
        useUnassignTeamFromWorkspaceMutation: () => [unassign]
      }),
    environment: () =>
      useEnvironmentAssignment({
        workspaceId,
        isEnvironmentsVisible: true,
        useGetEnvironmentsOfWorkspaceQuery: query,
        useAssignEnvironmentToWorkspaceMutation: () => [assign],
        useUnassignEnvironmentFromWorkspaceMutation: () => [unassign]
      })
  }[kind];

  function Editor() {
    const editor = useAssignment();
    return (
      <SistentThemeProvider>
        <button onClick={editor.handleAssignModal}>Open</button>
        <AssignmentModal
          open={editor.assignModal}
          onClose={editor.handleAssignModalClose}
          title="Assign items"
          name="Items"
          headerIcon={<span />}
          emptyStateIcon={<span />}
          assignableData={editor.data}
          originalAssignedData={editor.workspaceData}
          handleAssignedData={editor.handleAssignData}
          handleAssignablePage={editor.handleAssignablePage}
          handleAssignedPage={editor.handleAssignedPage}
          originalLeftCount={editor.availableTotalCount}
          originalRightCount={editor.assignedTotalCount}
          isAssignAllowed
          isRemoveAllowed
          onAssign={editor.handleAssign}
          saveStatus={editor.saveStatus}
          unconfirmedUndo={editor.unconfirmedUndo}
          retryLoad={editor.retryLoad}
          disableTransfer={editor.disableTransferButton}
          helpText="Assign items"
        />
      </SistentThemeProvider>
    );
  }

  const { rerender } = render(<Editor />, { wrapper });
  click('Open');
  fireEvent.click(screen.getByText(available.name));
  click('move selected right');
  return { assign, unassign, refresh: () => rerender(<Editor />) };
}

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string) => fireEvent.click(button(name));
const assigned = () => within(screen.getAllByRole('list')[1]);
const expectClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

it.each(['design', 'view', 'team', 'environment'] as const)(
  'keeps a failed %s assignment available to retry until the request succeeds',
  async (kind) => {
    const { assign, unassign } = renderAssignment(kind);
    const save = Promise.withResolvers<void>();
    const retry = Promise.withResolvers<void>();
    assign.mockReturnValueOnce({ unwrap: () => save.promise });
    assign.mockReturnValueOnce({ unwrap: () => retry.promise });
    click('Save');
    const payload = { workspaceId, [`${kind}Id`]: available.id };
    expect(assign).toHaveBeenCalledWith(payload);
    expect(button('Saving…').disabled).toBe(true);
    fireEvent.click(screen.getByTestId('modal-close-btn'));
    expect(assigned().getByText(available.name)).toBeTruthy();

    await act(async () => save.reject({ status: 503 }));
    expect(screen.getByRole('alert').textContent).toMatch(/try again/i);
    expect(assigned().getByText(available.name)).toBeTruthy();
    expect(button('Save').disabled).toBe(false);
    click('Save');
    expect(assign).toHaveBeenCalledTimes(2);
    expect(assign).toHaveBeenLastCalledWith(payload);
    expect(unassign).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => retry.resolve());
    await expectClosed();
  }
);

it.each(['design', 'view', 'team', 'environment'] as const)(
  'blocks bulk moves on partially loaded %s lists even after a failed save',
  async (kind) => {
    const items = [available, { id: 'other', name: 'Other item' }];
    const left = { [`${kind}s`]: items, totalCount: 50 };
    const right = { [`${kind}s`]: [existing], totalCount: 30 };
    const { assign } = renderAssignment(kind, items, ({ filter }, { skip }) => ({
      currentData: skip ? undefined : filter ? left : right
    }));
    const expectBulkMovesDisabled = () => {
      expect(button('move all right').disabled).toBe(true);
      expect(button('move all left').disabled).toBe(true);
    };
    expectBulkMovesDisabled();

    const save = Promise.withResolvers<void>();
    assign.mockReturnValueOnce({ unwrap: () => save.promise });
    click('Save');
    expectBulkMovesDisabled();
    await act(async () => save.reject({ status: 503 }));
    expect(button('Save').disabled).toBe(false);
    expectBulkMovesDisabled();
  }
);

function scrollToEnd(side: 'left' | 'right') {
  const sentinel = document.getElementById(`${side}List`)!;
  act(() => intersections.get(sentinel)!());
}

it.each(['design', 'view', 'team', 'environment'] as const)(
  'keeps the failed %s move while loading both lists and editing the next page',
  async (kind) => {
    const page = (item: typeof available) => ({ [`${kind}s`]: [item], totalCount: 26 });
    const left = [page(available), page({ id: 'next', name: 'Next available' })];
    const right = [page(existing), page({ id: 'added', name: 'Next assigned' })];
    let nextPageReady = false;
    const { assign, unassign, refresh } = renderAssignment(
      kind,
      [available],
      ({ filter, page }, { skip }) => ({
        currentData:
          skip || (page === 1 && !nextPageReady) ? undefined : (filter ? left : right)[page]
      })
    );
    assign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
    assign.mockReturnValue({ unwrap: () => Promise.resolve() });
    click('Save');
    await screen.findByRole('alert');

    scrollToEnd('right');
    scrollToEnd('left');
    scrollToEnd('right');
    scrollToEnd('left');
    nextPageReady = true;
    refresh();
    expect(assigned().getByText('Next assigned')).toBeTruthy();
    expect(screen.getAllByText(available.name)).toHaveLength(1);
    expect(assigned().getByText(available.name)).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByText('Next available'));
    click('move selected right');
    click('Save');
    await expectClosed();
    expect(assign.mock.calls).toEqual(
      [available.id, available.id, 'next'].map((id) => [{ workspaceId, [`${kind}Id`]: id }])
    );
    expect(unassign).not.toHaveBeenCalled();
  }
);

it('keeps a committed addition and a failed removal distinct across refresh and paging', async () => {
  let left = { teams: [available], totalCount: 1 };
  const right = [
    { teams: [existing], totalCount: 26 },
    { teams: [{ id: 'next', name: 'Next assigned' }], totalCount: 27 }
  ];
  const { assign, unassign, refresh } = renderAssignment(
    'team',
    [available],
    ({ filter, page }) => ({ data: filter ? left : right[page] })
  );
  fireEvent.click(screen.getByText(existing.name));
  click('move selected left');
  assign.mockReturnValue({ unwrap: () => Promise.resolve() });
  unassign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
  unassign.mockReturnValueOnce({ unwrap: () => Promise.resolve() });
  click('Save');
  await screen.findByRole('alert');

  right[0] = { teams: [existing, available], totalCount: 27 };
  refresh();
  left = { teams: [available, { id: 'stale', name: 'Stale prefix' }], totalCount: 26 };
  refresh();
  scrollToEnd('left');
  expect(screen.queryByText('Stale prefix')).toBeNull();
  expect(button('move all right').disabled).toBe(true);
  left = { teams: [], totalCount: 0 };
  refresh();
  left = { teams: [available, { id: 'external', name: 'Other available' }], totalCount: 2 };
  right[0] = { teams: [existing], totalCount: 26 };
  refresh();
  expect(screen.getByText('Other available')).toBeTruthy();
  scrollToEnd('right');
  expect(assigned().queryByText('Next assigned')).toBeNull();
  expect(button('move all left').disabled).toBe(true);
  right[1] = { ...right[1], totalCount: 26 };
  scrollToEnd('right');
  expect(assigned().getByText('Next assigned')).toBeTruthy();
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(screen.getAllByText(available.name)).toHaveLength(1);
  expect(within(screen.getAllByRole('list')[0]).getByText(existing.name)).toBeTruthy();
  expect(assigned().queryByText(existing.name)).toBeNull();
  click('Save');
  await expectClosed();
  expect(assign).toHaveBeenCalledTimes(1);
  expect(unassign.mock.calls).toEqual([
    [{ workspaceId, teamId: existing.id }],
    [{ workspaceId, teamId: existing.id }]
  ]);
});

it('retains an unconfirmed write through a second mixed save', async () => {
  const teams = [
    available,
    ...Array.from({ length: 49 }, (_, i) => ({ id: String(i + 2), name: `Team ${i + 2}` }))
  ];
  let pages = [teams.slice(0, 25), teams.slice(25)].map((rows) => ({
    teams: rows,
    totalCount: 50
  }));
  const right = { teams: [existing], totalCount: 1 };
  const { assign, refresh } = renderAssignment('team', teams, ({ filter, page }) => ({
    data: filter ? pages[page] : right
  }));
  scrollToEnd('left');
  for (const id of ['40', '50']) fireEvent.click(screen.getByText(`Team ${id}`));
  click('move selected right');
  let attempt = 1;
  assign.mockImplementation(({ teamId }) => ({
    unwrap: () =>
      teamId === available.id || attempt >= 3 || (attempt === 2 && teamId === '50')
        ? Promise.resolve()
        : Promise.reject({ status: 503 })
  }));
  click('Save');
  await screen.findByRole('alert');
  attempt++;
  click('Save');
  await screen.findByRole('alert');
  scrollToEnd('left');
  expect(screen.queryByText('Team 2')).toBeNull();
  const fresh = teams.slice(1, -1);
  pages = [fresh.slice(0, 25), fresh.slice(25)].map((rows) => ({ teams: rows, totalCount: 48 }));
  refresh();
  scrollToEnd('left');
  expect(screen.getByText('Team 26')).toBeTruthy();
  expect(button('move all right').disabled).toBe(false);
  attempt++;
  click('Save');
  await expectClosed();
  expect(assign.mock.calls.map(([arg]) => arg.teamId)).toEqual([
    available.id,
    '40',
    '50',
    '40',
    '50',
    '40'
  ]);
});

it('rebuilds shifted team pages while retaining committed and failed moves', async () => {
  const teams = [
    available,
    ...Array.from({ length: 50 }, (_, i) => ({
      id: String(i + 2),
      name: `Team ${i + 2}`
    }))
  ];
  const pages = (rows: typeof teams) =>
    [0, 25, 50].map((start) => ({ teams: rows.slice(start, start + 25), totalCount: rows.length }));
  let left = pages(teams);
  let right = pages([existing]);
  const { assign, unassign, refresh } = renderAssignment('team', teams, ({ filter, page }) => ({
    data: (filter ? left : right)[page]
  }));
  scrollToEnd('left');
  expect(screen.getByText('Team 50')).toBeTruthy();
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  assign.mockReturnValue({ unwrap: () => Promise.resolve() });
  const removal = Promise.withResolvers<void>();
  unassign.mockReturnValueOnce({ unwrap: () => removal.promise });
  unassign.mockReturnValueOnce({ unwrap: () => Promise.resolve() });
  click('Save');
  await act(async () => removal.reject({ status: 503 }));
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(within(screen.getAllByRole('list')[0]).getByText(existing.name)).toBeTruthy();
  expect(button('move all right').disabled).toBe(true);
  expect(button('move all left').disabled).toBe(true);
  scrollToEnd('left');

  const fresh = pages([...teams.slice(1), { id: '52', name: 'Team 52' }]);
  left[0] = fresh[0];
  right = pages([available, { id: 'other', name: 'Other assigned' }]);
  refresh();
  expect(assigned().getByText('Other assigned')).toBeTruthy();
  expect(screen.getByText('Team 26')).toBeTruthy();
  expect(button('move all right').disabled).toBe(true);
  scrollToEnd('left');
  expect(screen.getAllByText('Team 26')).toHaveLength(1);
  expect(screen.queryByText('Team 50')).toBeNull();
  left = fresh;
  refresh();
  scrollToEnd('left');
  expect(screen.getByText('Team 51')).toBeTruthy();
  expect(button('move all right').disabled).toBe(true);
  scrollToEnd('left');
  expect(screen.getByText('Team 52')).toBeTruthy();
  expect(button('move all right').disabled).toBe(false);
  fireEvent.click(screen.getByText('Team 26'));
  click('move selected right');
  click('Save');
  await expectClosed();
  expect(assign.mock.calls).toEqual([
    [{ workspaceId, teamId: available.id }],
    [{ workspaceId, teamId: '26' }]
  ]);
  expect(unassign.mock.calls).toEqual([
    [{ workspaceId, teamId: existing.id }],
    [{ workspaceId, teamId: existing.id }]
  ]);
});

it('reloads the first assigned page when a rejected removal shifted the second page', async () => {
  const rows = [
    existing,
    ...Array.from({ length: 49 }, (_, i) => ({ id: String(i + 2), name: `Team ${i + 2}` }))
  ];
  const pages = (rows: (typeof available)[]) =>
    [0, 25].map((start) => ({ teams: rows.slice(start, start + 25), totalCount: rows.length }));
  let right = pages(rows);
  const left = { teams: [available], totalCount: 1 };
  let refreshed = false;
  const { assign, unassign, refresh } = renderAssignment('team', [available], (args) => ({
    originalArgs: args,
    requestId: refreshed && !args.filter ? 'fresh' : 'cached',
    status: 'fulfilled',
    startedTimeStamp: refreshed && !args.filter ? Date.now() + 1000 : 1,
    currentData: args.filter ? left : right[args.page]
  }));
  fireEvent.click(assigned().getByText(available.name));
  click('move selected left');
  scrollToEnd('right');
  expect(assigned().getByText('Team 50')).toBeTruthy();
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  unassign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  await act(async () => {
    click('Save');
  });
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(button('move all left').disabled).toBe(true);
  right = pages(rows.slice(1));
  refreshed = true;
  refresh();
  expect(assigned().getByText('Team 26')).toBeTruthy();
  expect(button('move all left').disabled).toBe(true);
  scrollToEnd('right');
  expect(assigned().getByText('Team 50')).toBeTruthy();
  expect(button('move all left').disabled).toBe(false);
  expect(button('Save').disabled).toBe(true);
  expect(unassign).toHaveBeenCalledTimes(1);
  expect(assign).not.toHaveBeenCalled();
});

it('reuses the assigned RTK page when reopening before Save', async () => {
  const left = { teams: [available], totalCount: 1 };
  const queryFn = jest.fn(async () => ({ data: { teams: [existing], totalCount: 1 } }));
  const api = createApi({
    baseQuery: fakeBaseQuery(),
    endpoints: (build) => ({
      teams: build.query<typeof left, { page: number; filter?: string }>({ queryFn })
    })
  });
  renderAssignment(
    'team',
    [available],
    (args, options) => {
      const result = api.useTeamsQuery(args, { ...options, skip: options.skip || !!args.filter });
      return args.filter ? { data: left } : result;
    },
    ({ children }) => <ApiProvider api={api}>{children}</ApiProvider>
  );
  await screen.findByText(existing.name);
  click('Cancel');
  await expectClosed();
  click('Open');
  await screen.findByText(existing.name);
  expect(queryFn).toHaveBeenCalledTimes(1);
});

it('recovers a reused RTK request and preserves an undo after a lost response', async () => {
  const cached = Promise.withResolvers<void>();
  const current = Promise.withResolvers<void>();
  const queryFn = jest
    .fn()
    .mockImplementationOnce(async () => {
      await cached.promise;
      return { data: { teams: [], totalCount: 0 } };
    })
    .mockImplementation(async () => {
      await current.promise;
      return { data: { teams: [available, existing], totalCount: 2 } };
    });
  const api = createApi({
    baseQuery: fakeBaseQuery(),
    endpoints: (build) => ({
      teams: build.query<
        { teams: (typeof available)[]; totalCount: number },
        { page: number; filter?: string }
      >({ queryFn })
    })
  });
  const other = { id: 'other', name: 'Other team' };
  const left = { teams: [available, other], totalCount: 2 };
  let beforeSave = true;
  const { assign, unassign } = renderAssignment(
    'team',
    [available],
    (args, options) => {
      const result = api.useTeamsQuery(args, { ...options, skip: options.skip || !!args.filter });
      if (!options.skip && beforeSave) expect(options.refetchOnMountOrArgChange).toBeUndefined();
      return args.filter ? { data: left } : result;
    },
    ({ children }) => <ApiProvider api={api}>{children}</ApiProvider>
  );
  expect(queryFn).toHaveBeenCalledTimes(1);
  assign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  beforeSave = false;
  click('Save');
  await screen.findByRole('alert');
  fireEvent.click(assigned().getByText(available.name));
  click('move selected left');
  expect(button('Save').disabled).toBe(true);
  await act(async () => cached.resolve());
  await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByText(other.name));
  click('move selected right');
  expect(button('Save').disabled).toBe(true);
  click('Save');
  expect(assign).toHaveBeenCalledTimes(1);
  await act(async () => current.resolve());
  await screen.findByText(existing.name);
  expect(assigned().queryByText(available.name)).toBeNull();
  expect(button('Save').disabled).toBe(false);
  assign.mockReturnValue({ unwrap: () => Promise.resolve() });
  unassign.mockReturnValue({ unwrap: () => Promise.resolve() });
  click('Save');
  await expectClosed();
  expect(assign.mock.calls).toEqual([
    [{ workspaceId, teamId: available.id }],
    [{ workspaceId, teamId: other.id }]
  ]);
  expect(unassign.mock.calls).toEqual([[{ workspaceId, teamId: available.id }]]);
});

it.each([true, false])(
  'resolves an undo from a withheld available page (committed: %s)',
  async (committed) => {
    const other = { id: 'other', name: 'Other team' };
    const left = { teams: [available, other], totalCount: 2 };
    const right = { teams: [existing], totalCount: 1 };
    const after = committed ? { teams: [other], totalCount: 1 } : left;
    let delivered = false;
    const { assign, unassign, refresh } = renderAssignment('team', left.teams, (args, options) => {
      if (!options.refetchOnMountOrArgChange) return { data: args.filter ? left : right };
      return { data: delivered && args.filter ? after : undefined };
    });
    assign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
    click('Save');
    await screen.findByRole('alert');
    fireEvent.click(assigned().getByText(available.name));
    click('move selected left');
    fireEvent.click(screen.getByText(other.name));
    click('move selected right');
    expect(button('Save').disabled).toBe(true);
    delivered = true;
    refresh();
    expect(button('Save').disabled).toBe(false);
    assign.mockReturnValue({ unwrap: () => Promise.resolve() });
    unassign.mockReturnValue({ unwrap: () => Promise.resolve() });
    click('Save');
    await expectClosed();
    expect(assign.mock.calls).toEqual([
      [{ workspaceId, teamId: available.id }],
      [{ workspaceId, teamId: other.id }]
    ]);
    expect(unassign.mock.calls).toEqual(committed ? [[{ workspaceId, teamId: available.id }]] : []);
  }
);

it('keeps manual retry on a full page until a waited timestamp tie arrives', async () => {
  const teams = Array.from({ length: 25 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const right = { teams, totalCount: teams.length };
  const left = { teams: [available], totalCount: 1 };
  const timestamp = Date.now() + 60000;
  const refetch = jest.fn();
  let phase = 'cached';
  const { assign, refresh } = renderAssignment('team', [available], (args) => {
    if (args.filter) return { data: left };
    if (phase === 'untimestamped error') return { isError: true, refetch };
    return {
      isFetching: phase === 'waiting',
      data: phase === 'waiting' ? undefined : right,
      isError: phase === 'error',
      fulfilledTimeStamp: phase === 'cached' ? 1 : timestamp,
      refetch
    };
  });
  assign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');
  for (const failure of ['error', 'untimestamped error']) {
    phase = failure;
    refresh();
    expect(button('Retry loading')).toBeTruthy();
    phase = 'delivered';
    refresh();
    expect(button('Retry loading')).toBeTruthy();
    expect(refetch).not.toHaveBeenCalled();
    phase = 'waiting';
    refresh();
    phase = 'delivered';
    refresh();
    refresh();
    expect(screen.queryByRole('button', { name: 'Retry loading' })).toBeNull();
  }
});

it.each([
  ['untimestamped', false],
  ['rejected', false],
  ['resolved', false],
  ['void', false],
  ['resolved', true],
  ['void', true]
] as const)(
  'resolves an undo after a rejected read (%s, first timestamp on retry: %s)',
  async (outcome, firstTimestampOnRetry) => {
    const timestamped = outcome !== 'untimestamped';
    const stale = { teams: [{ id: 'stale', name: 'Stale team' }], totalCount: 1 };
    const left = { teams: [available], totalCount: 1 };
    const right = { teams: [existing], totalCount: 1 };
    const confirmed = { teams: [existing, available], totalCount: 2 };
    let fulfilledTimeStamp = timestamped ? Date.now() + 60000 : undefined;
    let phase = 'failed';
    const refetch = jest.fn().mockRejectedValue(Error('read failed'));
    if (!firstTimestampOnRetry && outcome === 'resolved') refetch.mockResolvedValueOnce(undefined);
    if (!firstTimestampOnRetry && outcome === 'void') refetch.mockReturnValueOnce(undefined);
    const { assign, unassign, refresh } = renderAssignment('team', left.teams, (args, options) => {
      if (!options.refetchOnMountOrArgChange) return { data: args.filter ? left : right };
      if (args.filter) return {};
      if (phase === 'failed' || phase === 'retry') {
        return {
          error: { status: 503 },
          refetch,
          fulfilledTimeStamp:
            firstTimestampOnRetry && phase === 'failed' ? undefined : fulfilledTimeStamp
        };
      }
      if (phase === 'stale' && fulfilledTimeStamp !== undefined) {
        return { data: stale, refetch, fulfilledTimeStamp: fulfilledTimeStamp - 1 };
      }
      return {
        data: phase === 'delivered' ? confirmed : undefined,
        isFetching: timestamped && phase === 'waiting',
        isError: timestamped && phase === 'waiting',
        refetch,
        fulfilledTimeStamp
      };
    });
    assign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
    click('Save');
    await screen.findByRole('button', { name: 'Retry loading' });
    fireEvent.click(assigned().getByText(available.name));
    click('move selected left');
    if (fulfilledTimeStamp !== undefined && !firstTimestampOnRetry) {
      fulfilledTimeStamp += 10;
      refresh();
      phase = 'delivered';
      refresh();
      expect(button('Save').disabled).toBe(true);
      expect(screen.getByRole('button', { name: 'Retry loading' })).toBeTruthy();
    }
    phase = firstTimestampOnRetry ? 'failed' : 'waiting';
    refresh();
    expect(button('Save').disabled).toBe(true);
    if (timestamped) {
      phase = firstTimestampOnRetry ? 'retry' : 'stale';
      refresh();
      expect(screen.getByRole('button', { name: 'Retry loading' })).toBeTruthy();
      expect(button('Save').disabled).toBe(true);
      if (outcome === 'resolved') refetch.mockResolvedValueOnce(undefined);
      if (outcome === 'void') refetch.mockReturnValueOnce(undefined);
      click('Retry loading');
      phase = 'stale';
      refresh();
      expect(assigned().queryByText('Stale team')).toBeNull();
      await screen.findByRole('button', { name: 'Retry loading' });
      expect(assigned().queryByText('Stale team')).toBeNull();
      expect(button('Save').disabled).toBe(true);
      phase = 'waiting';
      refresh();
      phase = 'stale';
      refresh();
      expect(screen.getByRole('button', { name: 'Retry loading' })).toBeTruthy();
      expect(button('Save').disabled).toBe(true);
      phase = 'waiting';
      refresh();
    }
    phase = 'delivered';
    refresh();
    expect(screen.queryByRole('button', { name: 'Retry loading' })).toBeNull();
    expect(button('Save').disabled).toBe(false);
    unassign.mockReturnValueOnce({ unwrap: () => Promise.resolve() });
    click('Save');
    await expectClosed();
    expect(refetch).toHaveBeenCalledTimes(timestamped ? 2 : 1);
    expect(assign).toHaveBeenCalledTimes(1);
    expect(unassign.mock.calls).toEqual([[{ workspaceId, teamId: available.id }]]);
  }
);

it('accepts a post-save reversal and reconciles only a complete fresh assigned list', async () => {
  const other = { id: 'other', name: 'Other available' };
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: String(i), name: `Assigned ${i}` }));
  const left = {
    teams: [
      available,
      other,
      ...Array.from({ length: 23 }, (_, i) => ({ id: `available-${i}`, name: `Available ${i}` }))
    ],
    totalCount: 26
  };
  const before = { teams: [existing, ...rows.slice(0, 24)], totalCount: 26 };
  const after = [
    { teams: rows, totalCount: 26 },
    { teams: [{ id: 'last', name: 'Last assigned' }], totalCount: 26 }
  ];
  let refreshed = false;
  let tailReady = false;
  const { assign, unassign, refresh } = renderAssignment('team', [available], (args, options) => {
    const fresh =
      refreshed && (args.page === 0 || (tailReady && options.refetchOnMountOrArgChange));
    return {
      originalArgs: args,
      requestId: fresh ? 'refresh' : 'cached',
      status: 'fulfilled',
      startedTimeStamp: fresh ? Date.now() + 1000 : 1,
      currentData: args.filter ? left : fresh ? after[args.page] : before
    };
  });
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  assign.mockReturnValue({ unwrap: () => Promise.resolve() });
  unassign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');
  refreshed = true;
  refresh();
  expect(screen.getByText(other.name)).toBeTruthy();
  expect(assigned().getByText('Assigned 24')).toBeTruthy();
  expect(button('Save').disabled).toBe(false);
  scrollToEnd('right');
  expect(button('move all left').disabled).toBe(true);
  tailReady = true;
  refresh();
  expect(assigned().getByText('Last assigned')).toBeTruthy();
  expect(button('Save').disabled).toBe(true);
  fireEvent.click(screen.getByText(other.name));
  click('move selected right');
  click('Save');
  await expectClosed();
  expect(unassign).toHaveBeenCalledTimes(1);
  expect(assign.mock.calls).toEqual([
    [{ workspaceId, teamId: available.id }],
    [{ workspaceId, teamId: other.id }]
  ]);
});

it('uses the refreshed total and recovers when the earlier assigned page was stale', async () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: String(i), name: `Assigned ${i}` }));
  const left = { teams: [available], totalCount: 1 };
  const right = [
    { teams: rows, totalCount: 25 },
    { teams: [rows[24], existing], totalCount: 27 }
  ];
  const requested: number[] = [];
  const { assign, refresh } = renderAssignment('team', [available], ({ filter, page }) => {
    if (!filter) requested.push(page);
    return { data: filter ? left : right[page] };
  });
  assign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');
  right[0] = { teams: rows, totalCount: 27 };
  refresh();
  scrollToEnd('right');
  expect(requested).toContain(1);
  expect(assigned().queryByText(existing.name)).toBeNull();
  right[0] = { teams: [{ id: 'first', name: 'New first' }, ...rows.slice(0, 24)], totalCount: 27 };
  refresh();
  expect(assigned().getByText('New first')).toBeTruthy();
  scrollToEnd('right');
  expect(assigned().getByText(existing.name)).toBeTruthy();
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(button('move all left').disabled).toBe(false);
});

it.each([false, true])(
  'reloads a conflicting assigned prefix and preserves the staged addition (failed save: %s)',
  async (failedSave) => {
    const rows = Array.from({ length: 26 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
    const inserted = { id: 'inserted', name: 'Inserted team' };
    const left = { teams: [available], totalCount: 1 };
    let serverRows = rows;
    const requests: number[] = [];
    const api = createApi({
      baseQuery: fakeBaseQuery(),
      endpoints: (build) => ({
        teams: build.query<typeof left, { page: number; filter?: string }>({
          queryFn: ({ page }) => {
            requests.push(page);
            return {
              data: {
                teams: serverRows.slice(page * 25, (page + 1) * 25),
                totalCount: serverRows.length
              }
            };
          }
        })
      })
    });
    const { assign, unassign } = renderAssignment(
      'team',
      [available],
      (args, options) => {
        const result = api.useTeamsQuery(args, { ...options, skip: options.skip || !!args.filter });
        return args.filter ? { data: left } : result;
      },
      ({ children }) => <ApiProvider api={api}>{children}</ApiProvider>
    );
    await screen.findByText('Team 24');
    if (failedSave) {
      assign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
      click('Save');
      await screen.findByRole('alert');
      await waitFor(() => expect(requests).toEqual([0, 0]));
      await waitFor(() => expect(assigned().getByText('Team 24')).toBeTruthy());
    }
    serverRows = [inserted, ...rows];
    visibleSentinels.add(document.getElementById('rightList')!);
    scrollToEnd('right');
    await screen.findByText('Team 25');
    for (const row of [...serverRows, available])
      expect(assigned().getAllByText(row.name)).toHaveLength(1);
    expect(requests).toEqual(failedSave ? [0, 0, 1, 0, 1] : [0, 1, 0, 1]);
    assign.mockReturnValue({ unwrap: () => Promise.resolve() });
    click('Save');
    await expectClosed();
    expect(assign).toHaveBeenCalledTimes(failedSave ? 2 : 1);
    expect(assign).toHaveBeenLastCalledWith({ workspaceId, teamId: available.id });
    expect(unassign).not.toHaveBeenCalled();
  }
);

it('refetches a withheld pre-save prefix delivered in the rebuild millisecond', () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const first = { teams: rows, totalCount: 26 };
  const overlap = { teams: [rows[24]], totalCount: 27 };
  const corrected = { teams: [existing, ...rows.slice(0, 24)], totalCount: 27 };
  const left = { teams: [available], totalCount: 1 };
  let delivered = false;
  const refetch = jest.fn();
  const { refresh } = renderAssignment('team', [available], (args, options) => {
    if (args.filter) return { data: left };
    if (args.page) return { data: overlap };
    if (!options.refetchOnMountOrArgChange) return { data: first };
    return {
      data: delivered ? (refetch.mock.calls.length ? corrected : first) : undefined,
      fulfilledTimeStamp: 1000,
      refetch
    };
  });
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1000);
  try {
    scrollToEnd('right');
    delivered = true;
    refresh();
    expect(refetch).toHaveBeenCalledTimes(1);
    refresh();
    expect(assigned().getByText(existing.name)).toBeTruthy();
  } finally {
    clock.mockRestore();
  }
});

it('rebuilds an overlapping prefix only once and keeps later unique rows reachable', async () => {
  const rows = Array.from({ length: 50 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const pages = [rows.slice(0, 25), [rows[24], ...rows.slice(25, 49)], [rows[49]]];
  const left = { teams: [available], totalCount: 1 };
  const requests: number[] = [];
  const api = createApi({
    baseQuery: fakeBaseQuery(),
    endpoints: (build) => ({
      teams: build.query<typeof left, { page: number; filter?: string }>({
        queryFn: ({ page }) => {
          requests.push(page);
          if (requests.length > 5) return { error: 'Unexpected additional page reset' };
          return { data: { teams: pages[page], totalCount: 51 } };
        }
      })
    })
  });
  const { assign } = renderAssignment(
    'team',
    [available],
    (args, options) => {
      const result = api.useTeamsQuery(args, { ...options, skip: options.skip || !!args.filter });
      return args.filter ? { data: left } : result;
    },
    ({ children }) => <ApiProvider api={api}>{children}</ApiProvider>
  );
  await screen.findByText('Team 24');
  visibleSentinels.add(document.getElementById('rightList')!);
  scrollToEnd('right');
  await screen.findByText('Team 49');
  expect(requests).toEqual([0, 1, 0, 1, 2]);
  expect(assigned().getAllByText('Team 24')).toHaveLength(1);
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(button('move all left').disabled).toBe(true);
  expect(assign).not.toHaveBeenCalled();
});

it.each([
  { corrected: true, returnsPromise: true },
  { corrected: false, returnsPromise: true },
  { corrected: false, returnsPromise: false }
])(
  'resumes paging after one first-page refetch (corrected: $corrected, promise: $returnsPromise)',
  async ({ corrected, returnsPromise }) => {
    const rows = Array.from({ length: 26 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
    let prefix = { teams: [available, ...rows.slice(1, 25)], totalCount: 26 };
    const tail = { teams: [rows[25]], totalCount: 26 };
    const right = { teams: [existing], totalCount: 1 };
    const read = Promise.withResolvers<void>();
    const refetch = jest.fn(() => (returnsPromise ? read.promise : undefined));
    const { assign, unassign } = renderAssignment('team', [available], (args) => ({
      data: args.filter ? (args.page ? tail : prefix) : right,
      refetch: args.filter ? refetch : undefined
    }));
    fireEvent.click(assigned().getByText(existing.name));
    click('move selected left');
    assign.mockReturnValue({ unwrap: () => Promise.resolve() });
    unassign.mockReturnValue({ unwrap: () => Promise.reject(Error('failed')) });
    await act(async () => click('Save'));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(button('move all right').disabled).toBe(true);
    if (corrected) prefix = { teams: rows.slice(0, 25), totalCount: 26 };
    await act(async () => read.resolve());
    scrollToEnd('left');
    expect(screen.getByText('Team 25')).toBeTruthy();
    expect(assigned().getByText(available.name)).toBeTruthy();
    expect(button('move all right').disabled).toBe(!corrected);
    expect(refetch).toHaveBeenCalledTimes(1);
  }
);

it('retains a confirmed move when a fresh prefix does not cover the stale tail', async () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const prefix = { teams: rows, totalCount: 26 };
  const initial = { teams: [available, ...rows.slice(1)], totalCount: 26 };
  const tail = { teams: [available], totalCount: 26 };
  const right = { teams: [existing], totalCount: 1 };
  const { assign, unassign } = renderAssignment('team', [available], (args, options) => ({
    data: args.filter
      ? args.page
        ? tail
        : options.refetchOnMountOrArgChange
          ? prefix
          : initial
      : right,
    fulfilledTimeStamp:
      args.filter && !args.page && options.refetchOnMountOrArgChange ? Date.now() + 1000 : 1
  }));
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  assign.mockReturnValue({ unwrap: () => Promise.resolve() });
  unassign.mockReturnValue({ unwrap: () => Promise.reject(Error('failed')) });
  click('Save');
  await screen.findByRole('alert');
  scrollToEnd('left');
  scrollToEnd('left');
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(button('move all right').disabled).toBe(true);
});

it('keeps bulk moves disabled when the opposite list confirms a lost write before a stale tail', async () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const initial = { teams: [available, ...rows.slice(0, 24)], totalCount: 26 };
  const prefix = { teams: [existing, ...rows.slice(0, 24)], totalCount: 26 };
  const right = { teams: [existing], totalCount: 1 };
  const applied = { teams: [available], totalCount: 1 };
  let freshPrefix = true;
  let tail = { teams: [available], totalCount: 26 };
  const { assign, unassign, refresh } = renderAssignment('team', [available], (args, options) => {
    if (!options.refetchOnMountOrArgChange) return { data: args.filter ? initial : right };
    if (args.filter && args.page) return { data: tail, fulfilledTimeStamp: 1 };
    return {
      data: args.filter ? prefix : applied,
      fulfilledTimeStamp: freshPrefix ? Date.now() + 1000 : 1
    };
  });
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  assign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  unassign.mockReturnValue({ unwrap: () => Promise.resolve() });
  await act(async () => {
    click('Save');
  });
  scrollToEnd('left');
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(button('Save').disabled).toBe(true);
  expect(button('move all right').disabled).toBe(true);
  freshPrefix = false;
  fireEvent.click(assigned().getByText(available.name));
  click('move selected left');
  unassign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  await act(async () => {
    click('Save');
  });
  expect(unassign).toHaveBeenLastCalledWith({ workspaceId, teamId: available.id });
  scrollToEnd('left');
  expect(button('Save').disabled).toBe(false);
  expect(button('move all right').disabled).toBe(true);
  tail = { teams: [rows[24]], totalCount: 26 };
  refresh();
  expect(screen.getByText('Team 24')).toBeTruthy();
  expect(button('move all right').disabled).toBe(false);
  expect(assign).toHaveBeenCalledTimes(1);
});

it('enables bulk assignment after a fresh assigned page confirms a reversal', async () => {
  const initial = { teams: [available], totalCount: 1 };
  const empty = { teams: [], totalCount: 0 };
  const untouched = { id: 'untouched', name: 'Untouched team' };
  const right = { teams: [existing, untouched], totalCount: 2 };
  let left = initial;
  let confirmed = false;
  const { assign, unassign, refresh } = renderAssignment('team', [available], (args) => ({
    data: args.filter ? left : right,
    fulfilledTimeStamp: !args.filter && confirmed ? Date.now() + 1000 : undefined
  }));
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  assign.mockReturnValue({ unwrap: () => Promise.resolve() });
  unassign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  left = empty;
  await act(async () => click('Save'));
  fireEvent.click(assigned().getByText(available.name));
  click('move selected left');
  await act(async () => click('Save'));
  expect(unassign).toHaveBeenCalledWith({ workspaceId, teamId: available.id });
  expect(assigned().getByText(untouched.name)).toBeTruthy();
  expect(button('move all left').disabled).toBe(true);
  confirmed = true;
  refresh();
  expect(button('move all left').disabled).toBe(false);
  left = initial;
  refresh();
  expect(button('move all right').disabled).toBe(false);
});

it('restores bulk eligibility when a corrected final page replaces an overlap', () => {
  const rows = Array.from({ length: 26 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const left = { teams: [available], totalCount: 1 };
  const prefix = { teams: rows.slice(0, 25), totalCount: 26 };
  let tail = { teams: [rows[24]], totalCount: 26 };
  const { refresh } = renderAssignment('team', [available], (args) => ({
    data: args.filter ? left : args.page ? tail : prefix,
    fulfilledTimeStamp: Date.now() + 1000
  }));
  scrollToEnd('right');
  scrollToEnd('right');
  expect(button('move all left').disabled).toBe(true);
  tail = { teams: [rows[25]], totalCount: 26 };
  refresh();
  expect(assigned().getByText('Team 25')).toBeTruthy();
  expect(button('move all left').disabled).toBe(false);
});

it('keeps paging past a repeated cached tail after a mixed save', async () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const initial = { teams: [available, ...rows.slice(1)], totalCount: 51 };
  const prefix = { teams: rows, totalCount: 51 };
  const tail = {
    teams: [rows[24], available, { id: 'middle', name: 'Middle team' }],
    totalCount: 51
  };
  const last = { teams: [{ id: 'last', name: 'Last team' }], totalCount: 51 };
  const right = { teams: [existing], totalCount: 1 };
  const { assign, unassign } = renderAssignment('team', [available], (args, options) => ({
    data: args.filter
      ? [options.refetchOnMountOrArgChange ? prefix : initial, tail, last][args.page]
      : right
  }));
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  assign.mockReturnValue({ unwrap: () => Promise.resolve() });
  unassign.mockReturnValue({ unwrap: () => Promise.reject(Error('failed')) });
  click('Save');
  await screen.findByRole('alert');
  scrollToEnd('left');
  scrollToEnd('left');
  expect(screen.getByText('Middle team')).toBeTruthy();
  scrollToEnd('left');
  expect(screen.getByText('Last team')).toBeTruthy();
  expect(screen.getAllByText(available.name)).toHaveLength(1);
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(button('move all right').disabled).toBe(true);
  expect(assign).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
  'recovers an opening read after a same-page wait (timestamped: %s)',
  async (timestamped) => {
    const left = { teams: [available], totalCount: 1 };
    const right = { teams: [existing], totalCount: 1 };
    const refetch = jest.fn().mockRejectedValue(Error('read failed'));
    let fulfilledTimeStamp = timestamped ? 1000 : undefined;
    let phase = 'failed';
    const { refresh } = renderAssignment('team', [available], (args) => {
      if (args.filter) return { data: left };
      if (phase === 'failed') return { error: true, refetch, fulfilledTimeStamp };
      return { data: phase === 'waiting' ? undefined : right, refetch, fulfilledTimeStamp };
    });
    await screen.findByRole('button', { name: 'Retry loading' });
    phase = 'waiting';
    refresh();
    phase = 'delivered';
    refresh();
    if (timestamped) {
      expect(assigned().queryByText(existing.name)).toBeNull();
      expect(screen.getByRole('button', { name: 'Retry loading' })).toBeTruthy();
      fulfilledTimeStamp = 1001;
      refresh();
    }
    expect(assigned().getByText(existing.name)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retry loading' })).toBeNull();
    expect(refetch).toHaveBeenCalledTimes(1);
  }
);

it('retries an initial error-only read once before manual recovery', async () => {
  const left = { teams: [available], totalCount: 1 };
  const right = { teams: [existing], totalCount: 1 };
  const refetch = jest
    .fn()
    .mockRejectedValueOnce(Error('automatic read failed'))
    .mockRejectedValueOnce(Error('manual read failed'))
    .mockResolvedValue(undefined);
  const { refresh, assign, unassign } = renderAssignment('team', [available], (args) => {
    if (args.filter) return { data: left };
    return refetch.mock.calls.length < 3 ? { error: { status: 503 }, refetch } : { data: right };
  });
  await act(async () => refresh());
  expect(refetch).toHaveBeenCalledTimes(1);
  await act(async () => click('Retry loading'));
  expect(assigned().getByText(available.name)).toBeTruthy();
  await act(async () => click('Retry loading'));
  refresh();
  expect(assigned().getByText(existing.name)).toBeTruthy();
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(assign).not.toHaveBeenCalled();
  expect(unassign).not.toHaveBeenCalled();
});

it('recovers a rejected prefix refetch when the host keeps its cached data', async () => {
  const left = { teams: [available], totalCount: 1 };
  const missing = { id: 'missing', name: 'Missing team' };
  let right = { teams: [existing, existing], totalCount: 2 };
  const refetch = jest
    .fn()
    .mockRejectedValueOnce(Error('prefix read failed'))
    .mockRejectedValueOnce(Error('automatic retry failed'))
    .mockImplementationOnce(async () => {
      right = { teams: [existing, missing], totalCount: 2 };
    });
  const { assign, unassign } = renderAssignment('team', [available], (args) =>
    args.filter ? { data: left } : { data: right, refetch }
  );
  await screen.findByRole('button', { name: 'Retry loading' });
  expect(refetch).toHaveBeenCalledTimes(2);
  await act(async () => click('Retry loading'));
  expect(assigned().getByText(missing.name)).toBeTruthy();
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry loading' })).toBeNull();
  expect(refetch).toHaveBeenCalledTimes(3);
  expect(assign).not.toHaveBeenCalled();
  expect(unassign).not.toHaveBeenCalled();
});

it('accepts a newer timestamp after a rejected read while keeping cached data retryable', async () => {
  const left = { teams: [available], totalCount: 1 };
  const missing = { id: 'missing', name: 'Recovered team' };
  let right = { teams: [existing, existing], totalCount: 2 };
  let fulfilledTimeStamp = Date.now();
  const refetch = jest.fn().mockRejectedValue(Error('read failed'));
  const { refresh, assign, unassign } = renderAssignment('team', [available], (args) =>
    args.filter ? { data: left } : { data: right, refetch, fulfilledTimeStamp }
  );
  await screen.findByRole('button', { name: 'Retry loading' });
  right = { teams: [existing, missing], totalCount: 2 };
  refresh();
  expect(assigned().queryByText(missing.name)).toBeNull();
  fulfilledTimeStamp++;
  refresh();
  expect(assigned().getByText(missing.name)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry loading' })).toBeNull();
  expect(refetch).toHaveBeenCalledTimes(2);
  expect(assign).not.toHaveBeenCalled();
  expect(unassign).not.toHaveBeenCalled();
});

it('keeps bulk transfer disabled when a changed tail total is delivered again', () => {
  const rows = Array.from({ length: 50 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const prefix = rows.slice(0, 25);
  const tail = rows.slice(25);
  const left = { teams: [available], totalCount: 1 };
  const { refresh } = renderAssignment('team', [available], (args) => {
    if (args.filter) return { data: left };
    return {
      data: { teams: args.page ? tail : prefix, totalCount: args.page ? 50 : 51 },
      fulfilledTimeStamp: Date.now() + 1000
    };
  });
  scrollToEnd('right');
  scrollToEnd('right');
  refresh();
  expect(assigned().getByText('Team 49')).toBeTruthy();
  expect(button('move all left').disabled).toBe(true);
});

it('resolves an undo from fresh presence on an overlapping tail before rebuilding', async () => {
  const other = { id: 'other', name: 'Other item' };
  const left = { teams: [available, other], totalCount: 26 };
  const tail = { teams: [available], totalCount: 26 };
  const right = { teams: [existing], totalCount: 26 };
  const { assign } = renderAssignment('team', left.teams, (args) => ({
    data: args.filter ? (args.page ? tail : left) : right,
    fulfilledTimeStamp: args.page ? Date.now() + 1000 : 1
  }));
  assign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');
  fireEvent.click(assigned().getByText(available.name));
  click('move selected left');
  fireEvent.click(screen.getByText(other.name));
  click('move selected right');
  expect(button('Save').disabled).toBe(true);
  scrollToEnd('left');
  expect(button('Save').disabled).toBe(false);
  assign.mockReturnValueOnce({ unwrap: () => Promise.resolve() });
  click('Save');
  await expectClosed();
  expect(assign.mock.calls).toEqual([
    [{ workspaceId, teamId: available.id }],
    [{ workspaceId, teamId: other.id }]
  ]);
});

it('updates bulk eligibility when only a duplicate changes', () => {
  const left = { teams: [available], totalCount: 1 };
  let right = { teams: [existing], totalCount: 1 };
  const { refresh } = renderAssignment('team', [available], (args) => ({
    data: args.filter ? left : right
  }));
  expect(button('move all left').disabled).toBe(false);
  right = { teams: [existing, existing], totalCount: 1 };
  refresh();
  expect(button('move all left').disabled).toBe(true);
});

it('keeps page zero selected until its replacement arrives, then loads the tail', async () => {
  const left = { teams: [available], totalCount: 1 };
  const rows = Array.from({ length: 26 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const duplicate = { teams: [...rows.slice(0, 24), rows[0]], totalCount: 26 };
  const corrected = { teams: rows.slice(0, 25), totalCount: 26 };
  const tail = { teams: rows.slice(25), totalCount: 26 };
  const replacement = Promise.withResolvers<void>();
  let prefix = duplicate;
  const refetch = jest.fn(() => replacement.promise);
  const { refresh } = renderAssignment('team', [available], (args) =>
    args.filter ? { data: left } : { data: args.page ? tail : prefix, refetch }
  );
  scrollToEnd('right');
  expect(screen.queryByText('Team 25')).toBeNull();
  prefix = corrected;
  refresh();
  expect(assigned().getByText('Team 24')).toBeTruthy();
  scrollToEnd('right');
  expect(screen.queryByText('Team 25')).toBeNull();
  await act(async () => replacement.resolve());
  expect(assigned().getByText('Team 24')).toBeTruthy();
  scrollToEnd('right');
  expect(assigned().getByText('Team 25')).toBeTruthy();
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(button('move all left').disabled).toBe(false);
});

it('retries a rejected short first page once while the sentinel stays visible', async () => {
  const left = { teams: [available], totalCount: 1 };
  const right = { teams: [existing], totalCount: 1 };
  let status = 'fulfilled';
  let requestId = 'initial';
  const refetch = jest.fn();
  const { assign, unassign, refresh } = renderAssignment('team', [available], (args) => ({
    originalArgs: args,
    status: args.filter ? status : 'fulfilled',
    requestId,
    startedTimeStamp: Date.now() + 1000,
    currentData: args.filter ? left : right,
    refetch
  }));
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  assign.mockReturnValue({ unwrap: () => Promise.resolve() });
  unassign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  visibleSentinels.add(document.getElementById('leftList')!);
  status = 'pending';
  click('Save');
  await screen.findByRole('alert');
  status = 'rejected';
  refresh();
  expect(refetch).toHaveBeenCalledTimes(1);
  requestId = 'second failure';
  refresh();
  scrollToEnd('left');
  expect(refetch).toHaveBeenCalledTimes(1);
  click('Retry loading');
  expect(refetch).toHaveBeenCalledTimes(2);
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(assign).toHaveBeenCalledTimes(1);
  expect(unassign).toHaveBeenCalledTimes(1);
});

it('continues scrolling when a failed save refresh reuses the visible page', async () => {
  const rows = [
    available,
    ...Array.from({ length: 24 }, (_, i) => ({ id: String(i), name: `Team ${i}` }))
  ];
  const pages = [
    { teams: rows, totalCount: 26 },
    { teams: [{ id: 'last', name: 'Last team' }], totalCount: 26 }
  ];
  const right = { teams: [existing], totalCount: 1 };
  let status = 'fulfilled';
  let tailStatus = 'rejected';
  const refetch = jest.fn((side: string, page: number) => {
    if (side === 'available' && page === 0) status = 'fulfilled';
    if (side === 'available' && page === 1) tailStatus = 'fulfilled';
  });
  const { assign, refresh } = renderAssignment('team', rows, (args) => ({
    originalArgs: args,
    status: args.filter ? (args.page === 0 ? status : tailStatus) : 'fulfilled',
    startedTimeStamp: Date.now() + 1000,
    requestId: String(args.page),
    currentData: args.filter ? pages[args.page] : right,
    refetch: () => refetch(args.filter ? 'available' : 'assigned', args.page)
  }));
  assign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  for (const row of rows.slice(1, -1)) fireEvent.click(screen.getByText(row.name));
  click('move selected right');
  status = 'pending';
  click('Save');
  await screen.findByRole('alert');
  visibleSentinels.add(document.getElementById('leftList')!);
  scrollToEnd('left');
  status = 'rejected';
  refresh();
  expect(refetch.mock.calls).toEqual([['available', 0]]);
  refresh();
  expect(refetch.mock.calls).toEqual([
    ['available', 0],
    ['available', 1]
  ]);
  refresh();
  expect(screen.getByText('Last team')).toBeTruthy();
  expect(assign).toHaveBeenCalledTimes(24);
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(button('Save').disabled).toBe(false);
});

it('does not repeat a lost removal when the available page already shows the item', async () => {
  const left = { teams: [available], totalCount: 1 };
  const right = { teams: [existing], totalCount: 50 };
  const confirmed = { teams: [existing], totalCount: 26 };
  let refreshed = false;
  const { assign, unassign, refresh } = renderAssignment('team', [available], (args) => {
    const fresh = refreshed && !!args.filter;
    return {
      originalArgs: args,
      requestId: fresh ? 'fresh' : 'cached',
      status: 'fulfilled',
      startedTimeStamp: fresh ? Date.now() + 1000 : 1,
      currentData: fresh ? confirmed : args.filter ? left : right
    };
  });
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  assign.mockReturnValue({ unwrap: () => Promise.resolve() });
  unassign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');
  expect(button('Save').disabled).toBe(false);

  refreshed = true;
  refresh();
  expect(button('Save').disabled).toBe(true);
  expect(within(screen.getAllByRole('list')[0]).getByText(existing.name)).toBeTruthy();
  fireEvent.click(screen.getByText(existing.name));
  click('move selected right');
  click('Save');
  await expectClosed();
  expect(unassign).toHaveBeenCalledTimes(1);
  expect(assign).toHaveBeenLastCalledWith({ workspaceId, teamId: existing.id });
});

it.each([
  { timestamp: 1000, wait: true, confirmed: true },
  { timestamp: 1000, wait: false, confirmed: false },
  { timestamp: 999, wait: true, confirmed: false }
])(
  'uses the loading transition to break timestamp ties: %o',
  async ({ timestamp, wait, confirmed }) => {
    const left = { teams: [available], totalCount: 1 };
    const right = { teams: [existing], totalCount: 1 };
    const applied = { teams: [existing, available], totalCount: 2 };
    let ready = !wait;
    const { assign, refresh } = renderAssignment('team', [available], (args, options) => {
      if (args.filter) return { data: left };
      if (!options.refetchOnMountOrArgChange) return { data: right };
      return { data: ready ? applied : undefined, fulfilledTimeStamp: timestamp };
    });
    assign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1000);
    try {
      await act(async () => {
        click('Save');
      });
      ready = true;
      refresh();
      expect(button('Save').disabled).toBe(confirmed);
      expect(assigned().getByText(available.name)).toBeTruthy();
      expect(assign).toHaveBeenCalledTimes(1);
    } finally {
      clock.mockRestore();
    }
  }
);

it('accepts an immediate post-save timestamp but not an older data-only snapshot', async () => {
  const left = { teams: [available], totalCount: 1 };
  const right = { teams: [existing], totalCount: 1 };
  const applied = { teams: [existing, available], totalCount: 2 };
  let fulfilledTimeStamp = 1;
  const { assign, refresh } = renderAssignment('team', [available], (args, options) => ({
    data: args.filter ? left : options.refetchOnMountOrArgChange ? applied : right,
    fulfilledTimeStamp: args.filter ? 1 : fulfilledTimeStamp
  }));
  assign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');
  expect(button('Save').disabled).toBe(false);
  fulfilledTimeStamp = Date.now() + 1000;
  refresh();
  expect(button('Save').disabled).toBe(true);
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(assign).toHaveBeenCalledTimes(1);
});

it.each(['incomplete', 'rejected'])(
  'keeps an undo open when the confirming read is %s',
  async (outcome) => {
    const other = { id: 'extra', name: 'Other item' };
    const left = { teams: [available, other], totalCount: 2 };
    const right = { teams: [existing], totalCount: 26 };
    const prefix = { teams: [other], totalCount: 26 };
    const tail = { teams: [available], totalCount: 26 };
    const reads = { available: 0, assigned: 0 };
    const { assign, unassign, refresh } = renderAssignment('team', left.teams, (args, options) => {
      const refreshed = options.refetchOnMountOrArgChange;
      const side = args.filter ? 'available' : 'assigned';
      const failed = refreshed && reads[side] < 2 && outcome === 'rejected';
      return {
        data: args.filter ? (refreshed ? prefix : left) : args.page ? tail : right,
        fulfilledTimeStamp: refreshed ? Date.now() + 1000 : 1,
        isError: failed,
        refetch: () => {
          reads[side]++;
        }
      };
    });
    assign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
    click('Save');
    await screen.findByRole('alert');
    fireEvent.click(assigned().getByText(available.name));
    click('move selected left');
    fireEvent.click(screen.getByText(other.name));
    click('move selected right');
    expect(button('Save').disabled).toBe(true);
    expect(button('Cancel').disabled).toBe(false);
    expect(screen.getByRole('alert').textContent).toMatch(/unconfirmed/i);
    click('Save');
    expect(assign).toHaveBeenCalledTimes(1);
    if (outcome === 'rejected') {
      expect(reads).toEqual({ available: 1, assigned: 1 });
      click('Retry loading');
      refresh();
    }
    scrollToEnd('right');
    expect(button('Save').disabled).toBe(false);
    assign.mockReturnValue({ unwrap: () => Promise.resolve() });
    unassign.mockReturnValue({ unwrap: () => Promise.resolve() });
    click('Save');
    await expectClosed();
    expect(unassign.mock.calls).toEqual([[{ workspaceId, teamId: available.id }]]);
    expect(assign).toHaveBeenCalledTimes(2);
  }
);

it('retries only the outstanding move after a data-only available page arrives', async () => {
  const left = { teams: [available], totalCount: 1 };
  const right = { teams: [existing], totalCount: 50 };
  const confirmed = { teams: [existing, available], totalCount: 2 };
  let delivered = false;
  const { assign, unassign, refresh } = renderAssignment('team', [available], (args, options) => {
    if (options.skip) return {};
    if (!args.filter) return { data: right };
    if (!options.refetchOnMountOrArgChange) return { data: left };
    return { data: delivered ? confirmed : undefined };
  });
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  assign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
  assign.mockReturnValueOnce({ unwrap: () => Promise.resolve() });
  unassign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');

  delivered = true;
  refresh();
  click('Save');
  await expectClosed();
  expect(assign).toHaveBeenCalledTimes(2);
  expect(unassign).toHaveBeenCalledTimes(1);
});

it('confirms a lost removal across two data-only pages with new result wrappers', async () => {
  const teams = Array.from({ length: 50 }, (_, i) => ({ id: String(i), name: `Team ${i}` }));
  const pages = [teams.slice(0, 25), teams.slice(25)];
  const left = { teams: [available], totalCount: 1 };
  const before = { teams: [existing, ...teams.slice(0, 24)], totalCount: 51 };
  let deliveredPage = -1;
  const { unassign, refresh } = renderAssignment('team', [available], (args, options) => {
    if (options.skip) return {};
    if (args.filter) return { data: left };
    if (!options.refetchOnMountOrArgChange) return { data: before };
    return {
      data: args.page <= deliveredPage ? { teams: pages[args.page], totalCount: 50 } : undefined
    };
  });
  fireEvent.click(assigned().getByText(available.name));
  fireEvent.click(assigned().getByText(existing.name));
  click('move selected left');
  unassign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');

  deliveredPage = 0;
  refresh();
  expect(button('Save').disabled).toBe(false);
  scrollToEnd('right');
  deliveredPage = 1;
  refresh();
  expect(assigned().getByText('Team 49')).toBeTruthy();
  expect(button('Save').disabled).toBe(true);
});

it('loads a new available page while the empty list sentinel stays visible', async () => {
  const rows = [
    available,
    ...Array.from({ length: 24 }, (_, i) => ({ id: String(i), name: `Team ${i}` }))
  ];
  const pages = [
    { teams: rows, totalCount: 25 },
    { teams: [{ id: 'last', name: 'Last team' }], totalCount: 26 }
  ];
  const right = { teams: [existing], totalCount: 1 };
  const { assign, refresh } = renderAssignment('team', rows, ({ filter, page }) => ({
    data: filter ? pages[page] : right
  }));
  click('move all right');
  assign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');
  visibleSentinels.add(document.getElementById('leftList')!);
  scrollToEnd('left');
  pages[0] = { teams: rows, totalCount: 26 };
  refresh();
  expect(screen.getByText('Last team')).toBeTruthy();
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(button('move all right').disabled).toBe(false);
  expect(assign).toHaveBeenCalledTimes(25);
});

it('moves all selectable views on either side of a complete page', async () => {
  const other = { id: 'second', name: 'Second view' };
  const missing = { name: 'Missing ID' };
  const left = { views: [available, missing, other], totalCount: 3 };
  const right = { views: [existing, missing], totalCount: 2 };
  const { assign, unassign } = renderAssignment('view', [available], ({ filter }) => ({
    data: filter ? left : right
  }));
  expect(screen.queryByText(missing.name)).toBeNull();
  expect(button('move all right').disabled).toBe(false);
  click('move all right');
  expect(assigned().getByText(other.name)).toBeTruthy();
  expect(button('move all left').disabled).toBe(false);
  click('move all left');
  unassign.mockReturnValue({ unwrap: () => Promise.resolve() });
  click('Save');
  await expectClosed();
  expect(unassign.mock.calls).toEqual([[{ workspaceId, viewId: existing.id }]]);
  expect(assign).not.toHaveBeenCalled();
});

it('waits for the whole batch and retries only the failed removal', async () => {
  const { assign, unassign } = renderAssignment('team');
  fireEvent.click(screen.getByText(existing.name));
  click('move selected left');
  const addition = Promise.withResolvers<void>();
  assign.mockReturnValue({ unwrap: () => addition.promise });
  unassign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
  unassign.mockReturnValueOnce({ unwrap: () => Promise.resolve() });
  await act(async () => {
    click('Save');
  });
  expect(button('Saving…').disabled).toBe(true);
  await act(async () => addition.resolve());
  expect(assigned().getByText(available.name)).toBeTruthy();
  expect(assigned().queryByText(existing.name)).toBeNull();
  click('Save');
  await expectClosed();
  expect(assign).toHaveBeenCalledTimes(1);
  expect(unassign).toHaveBeenCalledTimes(2);
  expect(unassign).toHaveBeenLastCalledWith({ workspaceId, teamId: existing.id });
});

it('clears the failed draft on explicit cancellation, even with cached query results', async () => {
  const { assign } = renderAssignment('design');
  assign.mockReturnValue({ unwrap: () => Promise.reject({ status: 503 }) });
  click('Save');
  await screen.findByRole('alert');
  click('Cancel');
  await expectClosed();
  click('Open');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(assigned().getByText(existing.name)).toBeTruthy();
  expect(assigned().queryByText(available.name)).toBeNull();
  expect(button('Save').disabled).toBe(true);
});

it('clears the error when a failed assignment is undone and another item is assigned', async () => {
  const other = { id: 'other', name: 'Other item' };
  const left = { designs: [available, other], totalCount: 2 };
  const right = { designs: [existing], totalCount: 1 };
  const { assign } = renderAssignment('design', left.designs, ({ filter }, options) => ({
    data: filter ? left : right,
    fulfilledTimeStamp: options.refetchOnMountOrArgChange ? Date.now() + 1000 : 1
  }));
  assign.mockReturnValueOnce({ unwrap: () => Promise.reject({ status: 503 }) });
  assign.mockReturnValueOnce({ unwrap: () => Promise.resolve() });
  click('Save');
  await screen.findByRole('alert');

  fireEvent.click(assigned().getByText(available.name));
  click('move selected left');
  expect(button('Save').disabled).toBe(true);
  fireEvent.click(screen.getByText(other.name));
  click('move selected right');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(assigned().getByText(existing.name)).toBeTruthy();
  expect(assigned().getByText(other.name)).toBeTruthy();
  click('Save');
  await expectClosed();
  expect(assign.mock.calls).toEqual([
    [{ workspaceId, designId: available.id }],
    [{ workspaceId, designId: other.id }]
  ]);
});

it.each([true, false])('respects independent transfer permissions (primary add: %s)', (canAdd) => {
  const assignedItems = jest.fn();
  const assignedViews = jest.fn();
  render(
    <SistentThemeProvider>
      <AssignmentModal
        open
        onClose={jest.fn()}
        title="Assign items"
        name="Items"
        headerIcon={<span />}
        emptyStateIcon={<span />}
        assignableData={[available]}
        originalAssignedData={[existing]}
        handleAssignedData={assignedItems}
        handleAssignablePage={jest.fn()}
        handleAssignedPage={jest.fn()}
        originalLeftCount={1}
        originalRightCount={1}
        isAssignAllowed={canAdd}
        isRemoveAllowed={!canAdd}
        showViews
        nameViews="Views"
        assignableViewsData={[available]}
        originalAssignedViewsData={[existing]}
        handleAssignedViewsData={assignedViews}
        originalLeftViewsCount={1}
        originalRightViewsCount={1}
        isAssignAllowedViews={!canAdd}
        isRemoveAllowedViews={canAdd}
        onAssign={jest.fn()}
        disableTransfer={false}
        helpText="Assign items"
      />
    </SistentThemeProvider>
  );

  [assignedItems, assignedViews].forEach((onChange, index) => {
    const add = index === 0 ? canAdd : !canAdd;
    const allowed = add ? 'right' : 'left';
    const forbidden = add ? 'left' : 'right';
    fireEvent.click(screen.getAllByText(available.name)[index]);
    fireEvent.click(screen.getAllByText(existing.name)[index]);
    for (const scope of ['all', 'selected']) {
      const moveButton = (direction: string) =>
        screen.getAllByRole('button', { name: `move ${scope} ${direction}` })[
          index
        ] as HTMLButtonElement;
      expect(moveButton(forbidden).disabled).toBe(true);
      expect(moveButton(allowed).disabled).toBe(false);
    }
    fireEvent.click(screen.getAllByRole('button', { name: `move selected ${allowed}` })[index]);
    expect(onChange).toHaveBeenLastCalledWith(add ? [existing, available] : []);
  });
});

it.each(['design', 'view', 'team', 'environment'] as const)(
  'replaces the cached %s page when a data-only query refreshes after Save',
  async (kind) => {
    const other = { id: 'other', name: 'Other item' };
    let left = { [`${kind}s`]: [available, other], totalCount: 2 };
    let right = { [`${kind}s`]: [existing], totalCount: 1 };
    const { assign, refresh } = renderAssignment(kind, [available, other], ({ filter }) => ({
      data: filter ? left : right
    }));
    assign.mockReturnValue({ unwrap: () => Promise.resolve() });
    click('Save');
    await expectClosed();
    click('Open');
    expect(within(screen.getAllByRole('list')[0]).getByText(available.name)).toBeTruthy();

    left = { [`${kind}s`]: [other], totalCount: 1 };
    right = { [`${kind}s`]: [existing, available], totalCount: 2 };
    refresh();
    expect(screen.getAllByText(other.name)).toHaveLength(1);
    expect(screen.getAllByText(available.name)).toHaveLength(1);
    expect(assigned().getByText(existing.name)).toBeTruthy();
    expect(assigned().getByText(available.name)).toBeTruthy();
    expect(button('Save').disabled).toBe(true);
  }
);

it.each(['design', 'view', 'team', 'environment'] as const)(
  'reopens %s assignments with each item only on its current side',
  async (kind) => {
    const page = (items: (typeof available)[]) => ({
      [`${kind}s`]: items,
      totalCount: items.length
    });
    const before = [page([available]), page([existing])];
    const after = [page([]), page([existing, available])];
    let current: typeof before | undefined = before;
    const { assign, refresh } = renderAssignment(kind, [available], ({ filter }) => {
      const side = filter ? 0 : 1;
      return { data: current?.[side] ?? before[side], currentData: current?.[side] };
    });
    assign.mockReturnValue({ unwrap: () => Promise.resolve() });
    click('Save');
    await expectClosed();

    current = undefined;
    click('Open');
    expect(screen.queryByText(available.name)).toBeNull();
    expect(screen.queryByText(existing.name)).toBeNull();
    current = after;
    refresh();
    expect(assigned().getByText(available.name)).toBeTruthy();
    expect(assigned().getByText(existing.name)).toBeTruthy();
    expect(screen.getAllByText(available.name)).toHaveLength(1);
    expect(button('Save').disabled).toBe(true);
  }
);
