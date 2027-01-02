/* eslint-disable @typescript-eslint/no-explicit-any */
import type { components } from '@meshery/schemas/constructs/v1beta1/view/View';
import { useEffect } from 'react';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult } from '../types';
import useAssignmentEditor, {
  currentAssignmentData,
  useAssignmentPages
} from './useAssignmentEditor';

type MesheryViewWithLocation = components['schemas']['MesheryViewWithLocation'];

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
  const available = useAssignmentPages<MesheryViewWithLocation>();
  const assigned = useAssignmentPages<MesheryViewWithLocation>();
  const [assignviewToWorkspace] = useAssignViewToWorkspaceMutation();
  const [unassignviewFromWorkspace] = useUnassignViewFromWorkspaceMutation();
  const { editor, skipQueries, isActivityOccurred } = useAssignmentEditor({
    available,
    assigned,
    assign: (viewId) => assignviewToWorkspace({ workspaceId, viewId }).unwrap(),
    unassign: (viewId) => unassignviewFromWorkspace({ workspaceId, viewId }).unwrap()
  });

  const viewsQuery = useGetViewsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: available.page,
      pagesize: available.pageSize,
      filter: '{"assigned":false}'
    }),
    {
      skip: skipQueries || !isViewsVisible
    }
  );
  const views = currentAssignmentData(viewsQuery);

  const viewsOfWorkspaceQuery = useGetViewsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: assigned.page,
      pagesize: assigned.pageSize
    }),
    {
      skip: skipQueries || !isViewsVisible
    }
  );
  const viewsOfWorkspace = currentAssignmentData(viewsOfWorkspaceQuery);

  useEffect(() => {
    if (skipQueries || !views?.views) return;
    const items: MesheryViewWithLocation[] = views.views;
    available.replace(
      items.filter((view) => typeof view.id === 'string'),
      views.totalCount
    );
  }, [views, skipQueries]);

  useEffect(() => {
    if (skipQueries || !viewsOfWorkspace?.views) return;
    const items: MesheryViewWithLocation[] = viewsOfWorkspace.views;
    assigned.replace(
      items.filter((view) => typeof view.id === 'string'),
      viewsOfWorkspace.totalCount
    );
  }, [viewsOfWorkspace, skipQueries]);

  return { ...editor, isActivityOccurred };
};

export default useViewAssignment;
