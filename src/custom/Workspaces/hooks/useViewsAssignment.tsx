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
  const { editor, reconcileAvailable, reconcileAssigned, skipQueries, isActivityOccurred } =
    useAssignmentEditor({
      available,
      assigned,
      assign: (viewId) => assignviewToWorkspace({ workspaceId, viewId }).unwrap(),
      unassign: (viewId) => unassignviewFromWorkspace({ workspaceId, viewId }).unwrap()
    });

  const viewsArgs = withDefaultPageArgs({
    workspaceId,
    page: available.page,
    pagesize: available.pageSize,
    filter: '{"assigned":false}'
  });
  const viewsQuery = useGetViewsOfWorkspaceQuery(viewsArgs, {
    refetchOnMountOrArgChange: available.refetchOnMountOrArgChange,
    skip: skipQueries || !isViewsVisible
  });
  const { data: views, fresh: viewsFresh } = useAssignmentResult(
    viewsQuery,
    viewsArgs,
    available.restartedAt
  );

  const viewsOfWorkspaceArgs = withDefaultPageArgs({
    workspaceId,
    page: assigned.page,
    pagesize: assigned.pageSize
  });
  const viewsOfWorkspaceQuery = useGetViewsOfWorkspaceQuery(viewsOfWorkspaceArgs, {
    refetchOnMountOrArgChange: assigned.refetchOnMountOrArgChange,
    skip: skipQueries || !isViewsVisible
  });
  const { data: viewsOfWorkspace, fresh: viewsOfWorkspaceFresh } = useAssignmentResult(
    viewsOfWorkspaceQuery,
    viewsOfWorkspaceArgs,
    assigned.restartedAt
  );

  useEffect(() => {
    if (skipQueries || !views?.views) return;
    available.replace(views.views, views.totalCount, viewsFresh, reconcileAvailable);
  }, [views, viewsFresh, skipQueries]);

  useEffect(() => {
    if (skipQueries || !viewsOfWorkspace?.views) return;
    assigned.replace(
      viewsOfWorkspace.views,
      viewsOfWorkspace.totalCount,
      viewsOfWorkspaceFresh,
      reconcileAssigned
    );
  }, [viewsOfWorkspace, viewsOfWorkspaceFresh, skipQueries]);

  return { ...editor, isActivityOccurred };
};

export default useViewAssignment;
