/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { withDefaultPageArgs } from '../../PerformersSection/PerformersSection';
import { AssignmentHookResult, Team } from '../types';
import useAssignmentEditor, {
  currentAssignmentData,
  useAssignmentPages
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
  const [teamsPage, setTeamsPage] = useState<number>(0);
  const available = useAssignmentPages<Team>();
  const teamsPageSize = 25;
  const [teamsOfWorkspacePage, setTeamsOfWorkspacePage] = useState<number>(0);
  const assigned = useAssignmentPages<Team>();
  const [assignTeamToWorkspace] = useAssignTeamToWorkspaceMutation();
  const [unassignTeamFromWorkspace] = useUnassignTeamFromWorkspaceMutation();
  const { editor, skipQueries } = useAssignmentEditor({
    workspaceData: assigned.items,
    assign: (teamId) => assignTeamToWorkspace({ workspaceId, teamId }).unwrap(),
    unassign: (teamId) => unassignTeamFromWorkspace({ workspaceId, teamId }).unwrap(),
    reset: () => {
      available.clear();
      assigned.clear();
      setTeamsPage(0);
      setTeamsOfWorkspacePage(0);
    }
  });

  const teamsQuery = useGetTeamsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: teamsPage,
      pagesize: teamsPageSize,
      filter: '{"assigned":false}'
    }),
    {
      skip: skipQueries || !isTeamsVisible
    }
  );
  const teams = currentAssignmentData(teamsQuery);

  const teamsOfWorkspaceQuery = useGetTeamsOfWorkspaceQuery(
    withDefaultPageArgs({
      workspaceId,
      page: teamsOfWorkspacePage,
      pagesize: teamsPageSize
    }),
    {
      skip: skipQueries || !isTeamsVisible
    }
  );
  const teamsOfWorkspace = currentAssignmentData(teamsOfWorkspaceQuery);

  useEffect(() => {
    if (skipQueries || !teams?.teams) return;
    available.replace(teamsPage, teams.teams, teams.totalCount);
  }, [teams, skipQueries]);

  useEffect(() => {
    if (skipQueries || !teamsOfWorkspace?.teams) return;
    assigned.replace(teamsOfWorkspacePage, teamsOfWorkspace.teams, teamsOfWorkspace.totalCount);
  }, [teamsOfWorkspace, skipQueries]);

  const handleAssignablePageTeam = () => {
    const pagesCount = Math.ceil(Number(teams?.totalCount) / teamsPageSize);
    if (teamsPage < pagesCount - 1) {
      setTeamsPage((prevTeamsPage) => prevTeamsPage + 1);
    }
  };

  const handleAssignedPageTeam = () => {
    const pagesCount = Math.ceil(Number(teamsOfWorkspace?.totalCount) / teamsPageSize);

    if (teamsOfWorkspacePage < pagesCount - 1) {
      setTeamsOfWorkspacePage((prevPage) => prevPage + 1);
    }
  };

  return {
    ...editor,
    data: available.items,
    workspaceData: assigned.items,
    availableTotalCount: available.totalCount,
    assignedTotalCount: assigned.totalCount,
    handleAssignablePage: handleAssignablePageTeam,
    handleAssignedPage: handleAssignedPageTeam
  };
};

export default useTeamAssignment;
