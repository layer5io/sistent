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
  const { editor, reconcileAvailable, reconcileAssigned, skipQueries } = useAssignmentEditor({
    available,
    assigned,
    assign: (teamId) => assignTeamToWorkspace({ workspaceId, teamId }).unwrap(),
    unassign: (teamId) => unassignTeamFromWorkspace({ workspaceId, teamId }).unwrap()
  });

  const teamsArgs = withDefaultPageArgs({
    workspaceId,
    page: available.page,
    pagesize: available.pageSize,
    filter: '{"assigned":false}'
  });
  const teamsQuery = useGetTeamsOfWorkspaceQuery(teamsArgs, {
    refetchOnMountOrArgChange: available.refetchOnMountOrArgChange,
    skip: skipQueries || !isTeamsVisible
  });
  const { data: teams, fresh: teamsFresh } = useAssignmentResult(
    teamsQuery,
    teamsArgs,
    available.restartedAt
  );

  const teamsOfWorkspaceArgs = withDefaultPageArgs({
    workspaceId,
    page: assigned.page,
    pagesize: assigned.pageSize
  });
  const teamsOfWorkspaceQuery = useGetTeamsOfWorkspaceQuery(teamsOfWorkspaceArgs, {
    refetchOnMountOrArgChange: assigned.refetchOnMountOrArgChange,
    skip: skipQueries || !isTeamsVisible
  });
  const { data: teamsOfWorkspace, fresh: teamsOfWorkspaceFresh } = useAssignmentResult(
    teamsOfWorkspaceQuery,
    teamsOfWorkspaceArgs,
    assigned.restartedAt
  );

  useEffect(() => {
    if (skipQueries || !teams?.teams) return;
    available.replace(teams.teams, teams.totalCount, teamsFresh, reconcileAvailable);
  }, [teams, teamsFresh, skipQueries]);

  useEffect(() => {
    if (skipQueries || !teamsOfWorkspace?.teams) return;
    assigned.replace(
      teamsOfWorkspace.teams,
      teamsOfWorkspace.totalCount,
      teamsOfWorkspaceFresh,
      reconcileAssigned
    );
  }, [teamsOfWorkspace, teamsOfWorkspaceFresh, skipQueries]);

  return editor;
};

export default useTeamAssignment;
