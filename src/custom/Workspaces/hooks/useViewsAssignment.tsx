/* eslint-disable @typescript-eslint/no-explicit-any */
import type { components } from '@meshery/schemas/constructs/v1beta1/view/View';
import { useEffect } from 'react';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult } from '../types';
import useAssignmentEditor, {
  useAssignmentPages,
  useAssignmentResult
} from './useAssignmentEditor';

type MesheryViewWithLocation = components['schemas']['MesheryViewWithLocation'];

const selectableView = (view: MesheryViewWithLocation) => typeof view.id === 'string';

interface useViewAssignmentProps {
  workspaceId: string;
  useGetViewsOfWorkspaceQuery: any;
  useAssignViewToWorkspaceMutation: any;
  useUnassignViewFromWorkspaceMutation: any;
  isViewsVisible: boolean;
}

const useViewAssignment = ({
  workspaceId,
  useGetViewsOfWorkspaceQuery,
  useAssignViewToWorkspaceMutation,
  useUnassignViewFromWorkspaceMutation,
  isViewsVisible
}: useViewAssignmentProps): AssignmentHookResult<MesheryViewWithLocation> => {
  const available = useAssignmentPages(selectableView);
  const assigned = useAssignmentPages(selectableView);
  const [assignviewToWorkspace] = useAssignViewToWorkspaceMutation();
  const [unassignviewFromWorkspace] = useUnassignViewFromWorkspaceMutation();
  const {
    getEditor,
    availablePage,
    assignedPage,
    reconcileAvailable,
    reconcileAssigned,
    skipQueries,
    isActivityOccurred
  } = useAssignmentEditor({
    available,
    assigned,
    assign: (viewId) => assignviewToWorkspace({ workspaceId, viewId }).unwrap(),
    unassign: (viewId) => unassignviewFromWorkspace({ workspaceId, viewId }).unwrap()
  });

  const skip = skipQueries || !isViewsVisible;
  const viewsArgs = withDefaultPageArgs({
    workspaceId,
    page: available.page,
    pagesize: available.pageSize,
    filter: '{"assigned":false}'
  });
  const viewsQuery = useGetViewsOfWorkspaceQuery(viewsArgs, {
    refetchOnMountOrArgChange: available.refetchOnMountOrArgChange,
    skip
  });
  const {
    data: views,
    fresh: viewsFresh,
    retry: retryAvailable
  } = useAssignmentResult(viewsQuery, viewsArgs, availablePage, skip, available.restartedAt);

  const viewsOfWorkspaceArgs = withDefaultPageArgs({
    workspaceId,
    page: assigned.page,
    pagesize: assigned.pageSize
  });
  const viewsOfWorkspaceQuery = useGetViewsOfWorkspaceQuery(viewsOfWorkspaceArgs, {
    refetchOnMountOrArgChange: assigned.refetchOnMountOrArgChange,
    skip
  });
  const {
    data: viewsOfWorkspace,
    fresh: viewsOfWorkspaceFresh,
    retry: retryAssigned
  } = useAssignmentResult(
    viewsOfWorkspaceQuery,
    viewsOfWorkspaceArgs,
    assignedPage,
    skip,
    assigned.restartedAt
  );

  useEffect(() => {
    if (skip || !views?.views) return;
    available.replace(
      views.views,
      views.totalCount,
      viewsFresh,
      reconcileAvailable,
      viewsQuery.refetch
    );
  }, [views, viewsFresh, skip]);

  useEffect(() => {
    if (skip || !viewsOfWorkspace?.views) return;
    assigned.replace(
      viewsOfWorkspace.views,
      viewsOfWorkspace.totalCount,
      viewsOfWorkspaceFresh,
      reconcileAssigned,
      viewsOfWorkspaceQuery.refetch
    );
  }, [viewsOfWorkspace, viewsOfWorkspaceFresh, skip]);

  return { ...getEditor(retryAvailable, retryAssigned), isActivityOccurred };
};

export default useViewAssignment;
