/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect } from 'react';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult, Environment } from '../types';
import useAssignmentEditor, {
  useAssignmentPages,
  useAssignmentResult
} from './useAssignmentEditor';

interface UseEnvironmentAssignmentProps {
  workspaceId: string;
  useGetEnvironmentsOfWorkspaceQuery: any;
  useAssignEnvironmentToWorkspaceMutation: any;
  useUnassignEnvironmentFromWorkspaceMutation: any;
  isEnvironmentsVisible?: boolean;
}

const useEnvironmentAssignment = ({
  workspaceId,
  useGetEnvironmentsOfWorkspaceQuery,
  useAssignEnvironmentToWorkspaceMutation,
  useUnassignEnvironmentFromWorkspaceMutation,
  isEnvironmentsVisible
}: UseEnvironmentAssignmentProps): AssignmentHookResult<Environment> => {
  const available = useAssignmentPages<Environment>();
  const assigned = useAssignmentPages<Environment>();
  const [assignEnvironmentToWorkspace] = useAssignEnvironmentToWorkspaceMutation();
  const [unassignEnvironmentFromWorkspace] = useUnassignEnvironmentFromWorkspaceMutation();
  const {
    getEditor,
    availablePage,
    assignedPage,
    reconcileAvailable,
    reconcileAssigned,
    skipQueries
  } = useAssignmentEditor({
    available,
    assigned,
    assign: (environmentId) =>
      assignEnvironmentToWorkspace({ workspaceId, environmentId }).unwrap(),
    unassign: (environmentId) =>
      unassignEnvironmentFromWorkspace({ workspaceId, environmentId }).unwrap()
  });

  const skip = skipQueries || !isEnvironmentsVisible;
  const environmentsArgs = withDefaultPageArgs({
    workspaceId,
    page: available.page,
    pagesize: available.pageSize,
    filter: '{"assigned":false}'
  });
  const environmentsQuery = useGetEnvironmentsOfWorkspaceQuery(environmentsArgs, {
    refetchOnMountOrArgChange: available.refetchOnMountOrArgChange,
    skip
  });
  const {
    data: environments,
    fresh: environmentsFresh,
    refreshing: availableRefreshing
  } = useAssignmentResult(
    environmentsQuery,
    environmentsArgs,
    availablePage,
    skip ? undefined : available.restartedAt
  );

  const environmentsOfWorkspaceArgs = withDefaultPageArgs({
    workspaceId,
    page: assigned.page,
    pagesize: assigned.pageSize
  });
  const environmentsOfWorkspaceQuery = useGetEnvironmentsOfWorkspaceQuery(
    environmentsOfWorkspaceArgs,
    {
      refetchOnMountOrArgChange: assigned.refetchOnMountOrArgChange,
      skip
    }
  );
  const {
    data: environmentsOfWorkspace,
    fresh: environmentsOfWorkspaceFresh,
    refreshing: assignedRefreshing
  } = useAssignmentResult(
    environmentsOfWorkspaceQuery,
    environmentsOfWorkspaceArgs,
    assignedPage,
    skip ? undefined : assigned.restartedAt
  );

  useEffect(() => {
    if (skip || !environments?.environments) return;
    available.replace(
      environments.environments,
      environments.totalCount,
      environmentsFresh,
      reconcileAvailable
    );
  }, [environments, environmentsFresh, skip]);

  useEffect(() => {
    if (skip || !environmentsOfWorkspace?.environments) return;
    assigned.replace(
      environmentsOfWorkspace.environments,
      environmentsOfWorkspace.totalCount,
      environmentsOfWorkspaceFresh,
      reconcileAssigned
    );
  }, [environmentsOfWorkspace, environmentsOfWorkspaceFresh, skip]);

  return getEditor(availableRefreshing || assignedRefreshing);
};

export default useEnvironmentAssignment;
