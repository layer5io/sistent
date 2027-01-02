/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect } from 'react';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult, Team } from '../types';
import useAssignmentEditor, {
  useAssignmentPages,
  useAssignmentResult
} from './useAssignmentEditor';

interface UseTeamAssignmentProps {
  workspaceId: string;
  useGetTeamsOfWorkspaceQuery: any;
  useAssignTeamToWorkspaceMutation: any;
  useUnassignTeamFromWorkspaceMutation: any;
  isTeamsVisible?: boolean;
}

const useTeamAssignment = ({
  workspaceId,
  useGetTeamsOfWorkspaceQuery,
  useAssignTeamToWorkspaceMutation,
  useUnassignTeamFromWorkspaceMutation,
  isTeamsVisible
}: UseTeamAssignmentProps): AssignmentHookResult<Team> => {
  const available = useAssignmentPages<Team>();
  const assigned = useAssignmentPages<Team>();
  const [assignTeamToWorkspace] = useAssignTeamToWorkspaceMutation();
  const [unassignTeamFromWorkspace] = useUnassignTeamFromWorkspaceMutation();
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
    assign: (teamId) => assignTeamToWorkspace({ workspaceId, teamId }).unwrap(),
    unassign: (teamId) => unassignTeamFromWorkspace({ workspaceId, teamId }).unwrap()
  });

  const skip = skipQueries || !isTeamsVisible;
  const teamsArgs = withDefaultPageArgs({
    workspaceId,
    page: available.page,
    pagesize: available.pageSize,
    filter: '{"assigned":false}'
  });
  const teamsQuery = useGetTeamsOfWorkspaceQuery(teamsArgs, {
    refetchOnMountOrArgChange: available.refetchOnMountOrArgChange,
    skip
  });
  const {
    data: teams,
    fresh: teamsFresh,
    retry: retryAvailable,
    replacing: replacingAvailable,
    refetch: refetchAvailable
  } = useAssignmentResult(teamsQuery, teamsArgs, availablePage, skip, available.restartedAt);

  const teamsOfWorkspaceArgs = withDefaultPageArgs({
    workspaceId,
    page: assigned.page,
    pagesize: assigned.pageSize
  });
  const teamsOfWorkspaceQuery = useGetTeamsOfWorkspaceQuery(teamsOfWorkspaceArgs, {
    refetchOnMountOrArgChange: assigned.refetchOnMountOrArgChange,
    skip
  });
  const {
    data: teamsOfWorkspace,
    fresh: teamsOfWorkspaceFresh,
    retry: retryAssigned,
    replacing: replacingAssigned,
    refetch: refetchAssigned
  } = useAssignmentResult(
    teamsOfWorkspaceQuery,
    teamsOfWorkspaceArgs,
    assignedPage,
    skip,
    assigned.restartedAt
  );

  useEffect(() => {
    if (skip) return;
    if (!teams?.teams) return available.waitForPrefix();
    available.replace(
      teams.teams,
      teams.totalCount,
      teamsFresh,
      reconcileAvailable,
      replacingAvailable,
      refetchAvailable
    );
  }, [teams, teamsFresh, replacingAvailable, skip]);

  useEffect(() => {
    if (skip) return;
    if (!teamsOfWorkspace?.teams) return assigned.waitForPrefix();
    assigned.replace(
      teamsOfWorkspace.teams,
      teamsOfWorkspace.totalCount,
      teamsOfWorkspaceFresh,
      reconcileAssigned,
      replacingAssigned,
      refetchAssigned
    );
  }, [teamsOfWorkspace, teamsOfWorkspaceFresh, replacingAssigned, skip]);

  return getEditor(retryAvailable, retryAssigned);
};

export default useTeamAssignment;
