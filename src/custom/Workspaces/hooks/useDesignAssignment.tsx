/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect } from 'react';
import { Pattern } from '../../CustomCatalog/CustomCard';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult } from '../types';
import useAssignmentEditor, {
  currentAssignmentData,
  useAssignmentPages
} from './useAssignmentEditor';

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
  const available = useAssignmentPages<Pattern>();
  const assigned = useAssignmentPages<Pattern>();
  const [assignDesignToWorkspace] = useAssignDesignToWorkspaceMutation();
  const [unassignDesignFromWorkspace] = useUnassignDesignFromWorkspaceMutation();
  const { editor, skipQueries, isActivityOccurred } = useAssignmentEditor({
    available,
    assigned,
    assign: (designId) => assignDesignToWorkspace({ workspaceId, designId }).unwrap(),
    unassign: (designId) => unassignDesignFromWorkspace({ workspaceId, designId }).unwrap()
  });

  const designsArgs = withDefaultPageArgs({
    workspaceId,
    page: available.page,
    pagesize: available.pageSize,
    filter: '{"assigned":false}'
  });
  const designsQuery = useGetDesignsOfWorkspaceQuery(designsArgs, {
    refetchOnMountOrArgChange: available.refetchOnMountOrArgChange,
    skip: skipQueries || !isDesignsVisible
  });
  const designs = currentAssignmentData(designsQuery, designsArgs);

  const designsOfWorkspaceArgs = withDefaultPageArgs({
    workspaceId,
    page: assigned.page,
    pagesize: assigned.pageSize
  });
  const designsOfWorkspaceQuery = useGetDesignsOfWorkspaceQuery(designsOfWorkspaceArgs, {
    refetchOnMountOrArgChange: assigned.refetchOnMountOrArgChange,
    skip: skipQueries || !isDesignsVisible
  });
  const designsOfWorkspace = currentAssignmentData(designsOfWorkspaceQuery, designsOfWorkspaceArgs);

  useEffect(() => {
    if (skipQueries || !designs?.designs) return;
    available.replace(designs.designs, designs.totalCount);
  }, [designs, skipQueries]);

  useEffect(() => {
    if (skipQueries || !designsOfWorkspace?.designs) return;
    assigned.replace(designsOfWorkspace.designs, designsOfWorkspace.totalCount);
  }, [designsOfWorkspace, skipQueries]);

  return { ...editor, isActivityOccurred };
};

export default useDesignAssignment;
