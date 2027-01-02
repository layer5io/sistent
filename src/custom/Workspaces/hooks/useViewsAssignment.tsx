/* eslint-disable @typescript-eslint/no-explicit-any */
import type { components } from '@meshery/schemas/constructs/v1beta1/view/View';
import { useEffect, useState } from 'react';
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
  const [viewsPage, setviewsPage] = useState<number>(0);
  const available = useAssignmentPages<MesheryViewWithLocation>();
  const viewsPageSize = 25;
  const [viewsOfWorkspacePage, setviewsOfWorkspacePage] = useState<number>(0);
  const assigned = useAssignmentPages<MesheryViewWithLocation>();
  const [assignviewToWorkspace] = useAssignViewToWorkspaceMutation();
  const [unassignviewFromWorkspace] = useUnassignViewFromWorkspaceMutation();
  const { editor, skipQueries, isActivityOccurred } = useAssignmentEditor({
    workspaceData: assigned.items,
    assign: (viewId) => assignviewToWorkspace({ workspaceId, viewId }).unwrap(),
    unassign: (viewId) => unassignviewFromWorkspace({ workspaceId, viewId }).unwrap(),
    reset: () => {
      available.clear();
      assigned.clear();
      setviewsPage(0);
      setviewsOfWorkspacePage(0);
    }
  });

  const viewsQuery = useGetViewsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: viewsPage,
      pagesize: viewsPageSize,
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
      page: viewsOfWorkspacePage,
      pagesize: viewsPageSize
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
      viewsPage,
      items.filter((view) => typeof view.id === 'string'),
      views.totalCount
    );
  }, [views, skipQueries]);

  useEffect(() => {
    if (skipQueries || !viewsOfWorkspace?.views) return;
    const items: MesheryViewWithLocation[] = viewsOfWorkspace.views;
    assigned.replace(
      viewsOfWorkspacePage,
      items.filter((view) => typeof view.id === 'string'),
      viewsOfWorkspace.totalCount
    );
  }, [viewsOfWorkspace, skipQueries]);

  const handleAssignablePageview = (): void => {
    const pagesCount = Math.ceil(Number(views?.totalCount) / viewsPageSize);
    if (viewsPage < pagesCount - 1) {
      setviewsPage((prevviewsPage) => prevviewsPage + 1);
    }
  };

  const handleAssignedPageview = (): void => {
    const pagesCount = Math.ceil(Number(viewsOfWorkspace?.totalCount) / viewsPageSize);
    if (viewsOfWorkspacePage < pagesCount - 1) {
      setviewsOfWorkspacePage((prevPage) => prevPage + 1);
    }
  };

  return {
    ...editor,
    isActivityOccurred,
    data: available.items,
    workspaceData: assigned.items,
    availableTotalCount: available.totalCount,
    assignedTotalCount: assigned.totalCount,
    handleAssignablePage: handleAssignablePageview,
    handleAssignedPage: handleAssignedPageview
  };
};

export default useViewAssignment;
