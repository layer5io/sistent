/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect } from 'react';
import { Pattern } from '../../CustomCatalog/CustomCard';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult } from '../types';
import useAssignmentEditor, {
  useAssignmentPages,
  useAssignmentResult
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
    assign: (designId) => assignDesignToWorkspace({ workspaceId, designId }).unwrap(),
    unassign: (designId) => unassignDesignFromWorkspace({ workspaceId, designId }).unwrap()
  });

  const skip = skipQueries || !isDesignsVisible;
  const designsArgs = withDefaultPageArgs({
    workspaceId,
    page: available.page,
    pagesize: available.pageSize,
    filter: '{"assigned":false}'
  });
  const designsQuery = useGetDesignsOfWorkspaceQuery(designsArgs, {
    refetchOnMountOrArgChange: available.refetchOnMountOrArgChange,
    skip
  });
  const {
    data: designs,
    fresh: designsFresh,
    retry: retryAvailable,
    replacing: replacingAvailable,
    refetch: refetchAvailable
  } = useAssignmentResult(designsQuery, designsArgs, availablePage, skip, available.restartedAt);

  const designsOfWorkspaceArgs = withDefaultPageArgs({
    workspaceId,
    page: assigned.page,
    pagesize: assigned.pageSize
  });
  const designsOfWorkspaceQuery = useGetDesignsOfWorkspaceQuery(designsOfWorkspaceArgs, {
    refetchOnMountOrArgChange: assigned.refetchOnMountOrArgChange,
    skip
  });
  const {
    data: designsOfWorkspace,
    fresh: designsOfWorkspaceFresh,
    retry: retryAssigned,
    replacing: replacingAssigned,
    refetch: refetchAssigned
  } = useAssignmentResult(
    designsOfWorkspaceQuery,
    designsOfWorkspaceArgs,
    assignedPage,
    skip,
    assigned.restartedAt
  );

  useEffect(() => {
    if (skip) return;
    if (!designs?.designs) return available.waitForPrefix();
    available.replace(
      designs.designs,
      designs.totalCount,
      designsFresh,
      reconcileAvailable,
      replacingAvailable,
      refetchAvailable
    );
  }, [designs, designsFresh, replacingAvailable, skip]);

  useEffect(() => {
    if (skip) return;
    if (!designsOfWorkspace?.designs) return assigned.waitForPrefix();
    assigned.replace(
      designsOfWorkspace.designs,
      designsOfWorkspace.totalCount,
      designsOfWorkspaceFresh,
      reconcileAssigned,
      replacingAssigned,
      refetchAssigned
    );
  }, [designsOfWorkspace, designsOfWorkspaceFresh, replacingAssigned, skip]);

  return { ...getEditor(retryAvailable, retryAssigned), isActivityOccurred };
};

export default useDesignAssignment;
