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
  const { editor, reconcileAvailable, reconcileAssigned, skipQueries } = useAssignmentEditor({
    available,
    assigned,
    assign: (environmentId) =>
      assignEnvironmentToWorkspace({ workspaceId, environmentId }).unwrap(),
    unassign: (environmentId) =>
      unassignEnvironmentFromWorkspace({ workspaceId, environmentId }).unwrap()
  });

  const environmentsArgs = withDefaultPageArgs({
    workspaceId,
    page: available.page,
    pagesize: available.pageSize,
    filter: '{"assigned":false}'
  });
  const environmentsQuery = useGetEnvironmentsOfWorkspaceQuery(environmentsArgs, {
    refetchOnMountOrArgChange: available.refetchOnMountOrArgChange,
    skip: skipQueries || !isEnvironmentsVisible
  });
  const { data: environments, fresh: environmentsFresh } = useAssignmentResult(
    environmentsQuery,
    environmentsArgs,
    available.restartedAt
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
      skip: skipQueries || !isEnvironmentsVisible
    }
  );
  const { data: environmentsOfWorkspace, fresh: environmentsOfWorkspaceFresh } =
    useAssignmentResult(
      environmentsOfWorkspaceQuery,
      environmentsOfWorkspaceArgs,
      assigned.restartedAt
    );

  useEffect(() => {
    if (skipQueries || !environments?.environments) return;
    available.replace(
      environments.environments,
      environments.totalCount,
      environmentsFresh,
      reconcileAvailable
    );
  }, [environments, environmentsFresh, skipQueries]);

  useEffect(() => {
    if (skipQueries || !environmentsOfWorkspace?.environments) return;
    assigned.replace(
      environmentsOfWorkspace.environments,
      environmentsOfWorkspace.totalCount,
      environmentsOfWorkspaceFresh,
      reconcileAssigned
    );
  }, [environmentsOfWorkspace, environmentsOfWorkspaceFresh, skipQueries]);

  return editor;
};

export default useEnvironmentAssignment;
