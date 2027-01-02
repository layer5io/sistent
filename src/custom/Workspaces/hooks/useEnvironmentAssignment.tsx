/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult, Environment } from '../types';
import useAssignmentEditor, {
  currentAssignmentData,
  useAssignmentPages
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
  const [environmentsPage, setEnvironmentsPage] = useState<number>(0);
  const available = useAssignmentPages<Environment>();
  const environmentsPageSize = 25;
  const [environmentsOfWorkspacePage, setEnvironmentsOfWorkspacePage] = useState<number>(0);
  const assigned = useAssignmentPages<Environment>();
  const [assignEnvironmentToWorkspace] = useAssignEnvironmentToWorkspaceMutation();
  const [unassignEnvironmentFromWorkspace] = useUnassignEnvironmentFromWorkspaceMutation();
  const { editor, skipQueries } = useAssignmentEditor({
    workspaceData: assigned.items,
    assign: (environmentId) =>
      assignEnvironmentToWorkspace({ workspaceId, environmentId }).unwrap(),
    unassign: (environmentId) =>
      unassignEnvironmentFromWorkspace({ workspaceId, environmentId }).unwrap(),
    reset: () => {
      available.clear();
      assigned.clear();
      setEnvironmentsPage(0);
      setEnvironmentsOfWorkspacePage(0);
    }
  });

  const environmentsQuery = useGetEnvironmentsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: environmentsPage,
      pagesize: environmentsPageSize,
      filter: '{"assigned":false}'
    }),
    {
      skip: skipQueries || !isEnvironmentsVisible
    }
  );
  const environments = currentAssignmentData(environmentsQuery);

  const environmentsOfWorkspaceQuery = useGetEnvironmentsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: environmentsOfWorkspacePage,
      pagesize: environmentsPageSize
    }),
    {
      skip: skipQueries || !isEnvironmentsVisible
    }
  );
  const environmentsOfWorkspace = currentAssignmentData(environmentsOfWorkspaceQuery);

  useEffect(() => {
    if (skipQueries || !environments?.environments) return;
    available.replace(environmentsPage, environments.environments, environments.totalCount);
  }, [environments, skipQueries]);

  useEffect(() => {
    if (skipQueries || !environmentsOfWorkspace?.environments) return;
    assigned.replace(
      environmentsOfWorkspacePage,
      environmentsOfWorkspace.environments,
      environmentsOfWorkspace.totalCount
    );
  }, [environmentsOfWorkspace, skipQueries]);

  const handleAssignablePageEnvironment = () => {
    const pagesCount = Math.ceil(Number(environments?.totalCount) / environmentsPageSize);
    if (environmentsPage < pagesCount - 1) {
      setEnvironmentsPage((prevEnvironmentsPage) => prevEnvironmentsPage + 1);
    }
  };

  const handleAssignedPageEnvironment = () => {
    const pagesCount = Math.ceil(
      Number(environmentsOfWorkspace?.totalCount) / environmentsPageSize
    );
    if (environmentsOfWorkspacePage < pagesCount - 1) {
      setEnvironmentsOfWorkspacePage((prevPage) => prevPage + 1);
    }
  };

  return {
    ...editor,
    data: available.items,
    workspaceData: assigned.items,
    availableTotalCount: available.totalCount,
    assignedTotalCount: assigned.totalCount,
    handleAssignablePage: handleAssignablePageEnvironment,
    handleAssignedPage: handleAssignedPageEnvironment
  };
};

export default useEnvironmentAssignment;
