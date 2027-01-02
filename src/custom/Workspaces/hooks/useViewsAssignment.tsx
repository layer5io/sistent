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
    retry: retryAvailable,
    replacing: replacingAvailable,
    refetch: refetchAvailable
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
    retry: retryAssigned,
    replacing: replacingAssigned,
    refetch: refetchAssigned
  } = useAssignmentResult(
    viewsOfWorkspaceQuery,
    viewsOfWorkspaceArgs,
    assignedPage,
    skip,
    assigned.restartedAt
  );

  useEffect(() => {
    if (skip) return;
    if (!views?.views) return available.waitForPrefix();
    available.replace(
      views.views,
      views.totalCount,
      viewsFresh,
      reconcileAvailable,
      replacingAvailable,
      refetchAvailable
    );
  }, [views, viewsFresh, replacingAvailable, skip]);

  useEffect(() => {
    if (skip) return;
    if (!viewsOfWorkspace?.views) return assigned.waitForPrefix();
    assigned.replace(
      viewsOfWorkspace.views,
      viewsOfWorkspace.totalCount,
      viewsOfWorkspaceFresh,
      reconcileAssigned,
      replacingAssigned,
      refetchAssigned
    );
  }, [viewsOfWorkspace, viewsOfWorkspaceFresh, replacingAssigned, skip]);

  return { ...getEditor(retryAvailable, retryAssigned), isActivityOccurred };
};

export default useViewAssignment;
