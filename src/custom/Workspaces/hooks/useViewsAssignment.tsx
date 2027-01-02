/* eslint-disable @typescript-eslint/no-explicit-any */
import type { components } from '@meshery/schemas/constructs/v1beta1/view/View';
import { useEffect, useState } from 'react';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult } from '../types';
import useAssignmentEditor from './useAssignmentEditor';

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
  const [viewsData, setviewsData] = useState<MesheryViewWithLocation[]>([]);
  const viewsPageSize = 25;
  const [viewsOfWorkspacePage, setviewsOfWorkspacePage] = useState<number>(0);
  const [workspaceviewsData, setWorkspaceviewsData] = useState<MesheryViewWithLocation[]>([]);
  const [assignviewToWorkspace] = useAssignViewToWorkspaceMutation();
  const [unassignviewFromWorkspace] = useUnassignViewFromWorkspaceMutation();
  const editor = useAssignmentEditor({
    workspaceData: workspaceviewsData,
    assign: (viewId) => assignviewToWorkspace({ workspaceId, viewId }).unwrap(),
    unassign: (viewId) => unassignviewFromWorkspace({ workspaceId, viewId }).unwrap(),
    reset: () => {
      setviewsData([]);
      setWorkspaceviewsData([]);
      setviewsPage(0);
      setviewsOfWorkspacePage(0);
    }
  });
  const skipviews = !editor.assignModal || editor.saveStatus !== 'idle';

  const { data: views } = useGetViewsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: viewsPage,
      pagesize: viewsPageSize,
      filter: '{"assigned":false}'
    }),
    {
      skip: skipviews || !isViewsVisible
    }
  );

  const { data: viewsOfWorkspace } = useGetViewsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: viewsOfWorkspacePage,
      pagesize: viewsPageSize
    }),
    {
      skip: skipviews || !isViewsVisible
    }
  );

  useEffect(() => {
    if (skipviews || !views?.views) return;
    const items: MesheryViewWithLocation[] = views.views;
    setviewsData((prev) => [...prev, ...items.filter((view) => typeof view.id === 'string')]);
  }, [views, skipviews]);

  useEffect(() => {
    if (skipviews || !viewsOfWorkspace?.views) return;
    const items: MesheryViewWithLocation[] = viewsOfWorkspace.views;
    setWorkspaceviewsData((prev) => [
      ...prev,
      ...items.filter((view) => typeof view.id === 'string')
    ]);
  }, [viewsOfWorkspace, skipviews]);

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
    data: viewsData,
    workspaceData: workspaceviewsData,
    handleAssignablePage: handleAssignablePageview,
    handleAssignedPage: handleAssignedPageview
  };
};

export default useViewAssignment;
