/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { Pattern } from '../../CustomCatalog/CustomCard';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult } from '../types';
import useAssignmentEditor, { currentAssignmentData } from './useAssignmentEditor';

interface useDesignAssignmentProps {
  workspaceId: string;
  useGetDesignsOfWorkspaceQuery: any;
  useAssignDesignToWorkspaceMutation: any;
  useUnassignDesignFromWorkspaceMutation: any;
  isDesignsVisible?: boolean;
}

const useDesignAssignment = ({
  workspaceId,
  useGetDesignsOfWorkspaceQuery,
  useAssignDesignToWorkspaceMutation,
  useUnassignDesignFromWorkspaceMutation,
  isDesignsVisible
}: useDesignAssignmentProps): AssignmentHookResult<Pattern> => {
  const [designsPage, setDesignsPage] = useState<number>(0);
  const [designsData, setDesignsData] = useState<Pattern[]>([]);
  const designsPageSize = 25;
  const [designsOfWorkspacePage, setDesignsOfWorkspacePage] = useState<number>(0);
  const [workspaceDesignsData, setWorkspaceDesignsData] = useState<Pattern[]>([]);
  const [assignDesignToWorkspace] = useAssignDesignToWorkspaceMutation();
  const [unassignDesignFromWorkspace] = useUnassignDesignFromWorkspaceMutation();
  const { editor, skipQueries, isActivityOccurred } = useAssignmentEditor({
    workspaceData: workspaceDesignsData,
    assign: (designId) => assignDesignToWorkspace({ workspaceId, designId }).unwrap(),
    unassign: (designId) => unassignDesignFromWorkspace({ workspaceId, designId }).unwrap(),
    reset: () => {
      setDesignsData([]);
      setWorkspaceDesignsData([]);
      setDesignsPage(0);
      setDesignsOfWorkspacePage(0);
    }
  });

  const designsQuery = useGetDesignsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: designsPage,
      pagesize: designsPageSize,
      filter: '{"assigned":false}'
    }),
    {
      skip: skipQueries || !isDesignsVisible
    }
  );
  const designs = currentAssignmentData(designsQuery);

  const designsOfWorkspaceQuery = useGetDesignsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: designsOfWorkspacePage,
      pagesize: designsPageSize
    }),
    {
      skip: skipQueries || !isDesignsVisible
    }
  );
  const designsOfWorkspace = currentAssignmentData(designsOfWorkspaceQuery);

  useEffect(() => {
    if (skipQueries || !designs?.designs) return;
    setDesignsData((prev) => [...prev, ...designs.designs]);
  }, [designs, skipQueries]);

  useEffect(() => {
    if (skipQueries || !designsOfWorkspace?.designs) return;
    setWorkspaceDesignsData((prev) => [...prev, ...designsOfWorkspace.designs]);
  }, [designsOfWorkspace, skipQueries]);

  const handleAssignablePageDesign = (): void => {
    const pagesCount = Math.ceil(Number(designs?.totalCount) / designsPageSize);
    if (designsPage < pagesCount - 1) {
      setDesignsPage((prevDesignsPage) => prevDesignsPage + 1);
    }
  };

  const handleAssignedPageDesign = (): void => {
    const pagesCount = Math.ceil(Number(designsOfWorkspace?.totalCount) / designsPageSize);
    if (designsOfWorkspacePage < pagesCount - 1) {
      setDesignsOfWorkspacePage((prevPage) => prevPage + 1);
    }
  };

  return {
    ...editor,
    isActivityOccurred,
    data: designsData,
    workspaceData: workspaceDesignsData,
    handleAssignablePage: handleAssignablePageDesign,
    handleAssignedPage: handleAssignedPageDesign
  };
};

export default useDesignAssignment;
