import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import UserInviteModal from '../custom/DashboardWidgets/GettingStartedWidget/InviteUserModal';
import { SistentThemeProvider } from '../theme';

const orgs = {
  organizations: [
    { id: 'org-a', name: 'Org A' },
    { id: 'org-b', name: 'Org B' }
  ]
};
const orgRoles = { roles: [{ roleName: 'user' }] };

type TeamsResponse = { teams: { id: string; name: string }[] };

const teamsOf = (orgId: string): TeamsResponse => ({
  teams: [{ id: `team-${orgId}`, name: `Team of ${orgId}` }]
});

const renderModal = (
  loadTeams = (orgId: string): Promise<TeamsResponse> => Promise.resolve(teamsOf(orgId))
) => {
  const userInvite = jest.fn(() => ({ unwrap: () => Promise.resolve({}) }));
  const getTeams = jest.fn(({ orgId }: { orgId: string }) => ({
    unwrap: () => loadTeams(orgId)
  }));
  const notificationHandlers = { handleSuccess: jest.fn(), handleError: jest.fn() };

  render(
    <SistentThemeProvider>
      <UserInviteModal
        open
        handleInviteModalClose={jest.fn()}
        setLoading={jest.fn()}
        setInviteModal={jest.fn()}
        currentOrgId="org-a"
        useGetOrgsQuery={() => ({ data: orgs })}
        useGetUserOrgRolesQuery={() => ({ data: orgRoles })}
        useHandleUserInviteMutation={() => [userInvite]}
        useNotificationHandlers={() => notificationHandlers}
        isAssignUserRolesAllowed={false}
        useLazyGetTeamsQuery={() => [getTeams]}
      />
    </SistentThemeProvider>
  );
  return { userInvite, getTeams };
};

const chooseOrg = async (name: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Organization' }));
  fireEvent.click(await screen.findByRole('option', { name }));
};

const openTeams = () =>
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Team(s)' }), { key: 'ArrowDown' });

const addTeam = async (name: string) => {
  fireEvent.change(screen.getByLabelText('Team(s)'), { target: { value: 'Team' } });
  fireEvent.click(await screen.findByRole('option', { name }, { timeout: 2000 }));
  expect(screen.queryByText(name)).not.toBeNull();
};

describe('UserInviteModal teams', () => {
  it.each([
    ['Org B', 'org-b'],
    ['None', 'none']
  ])('clears the selected teams when switching to %s', async (nextOrg, nextOrgId) => {
    const { userInvite } = renderModal();
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: 'new@example.com' } });
    await chooseOrg('Org A');
    await addTeam('Team of org-a');

    await chooseOrg(nextOrg);
    expect(screen.queryByText('Team of org-a')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Send Invite' }));
    await waitFor(() => expect(userInvite).toHaveBeenCalledTimes(1));
    expect(userInvite).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: nextOrgId,
        body: expect.objectContaining({ org_name: nextOrg, teams: [] })
      })
    );
  });

  it('keeps the selected teams when the same organization is chosen again', async () => {
    renderModal();
    await chooseOrg('Org A');
    await addTeam('Team of org-a');

    await chooseOrg('Org A');
    expect(screen.queryByText('Team of org-a')).not.toBeNull();
  });

  it('stops offering the previous organization teams while the new ones load', async () => {
    renderModal((orgId) =>
      orgId === 'org-a' ? Promise.resolve(teamsOf(orgId)) : new Promise(() => {})
    );
    await chooseOrg('Org A');
    openTeams();
    await screen.findByRole('option', { name: 'Team of org-a' }, { timeout: 2000 });

    await chooseOrg('Org B');
    openTeams();
    expect(screen.queryByRole('option', { name: 'Team of org-a' })).toBeNull();
  });

  it('ignores teams that arrive after switching to another organization', async () => {
    let sendOrgATeams: (response: TeamsResponse) => void = () => {};
    const { getTeams } = renderModal((orgId) =>
      orgId === 'org-a'
        ? new Promise((resolve) => (sendOrgATeams = resolve))
        : new Promise(() => {})
    );
    await chooseOrg('Org A');
    await waitFor(() => expect(getTeams).toHaveBeenCalledTimes(1));

    await chooseOrg('Org B');
    await act(async () => sendOrgATeams(teamsOf('org-a')));
    openTeams();
    expect(screen.queryByRole('option', { name: 'Team of org-a' })).toBeNull();
  });

  it('sends the teams picked for the chosen organization', async () => {
    const { userInvite } = renderModal();
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: 'new@example.com' } });
    await chooseOrg('Org A');
    await addTeam('Team of org-a');

    fireEvent.click(screen.getByRole('button', { name: 'Send Invite' }));
    await waitFor(() => expect(userInvite).toHaveBeenCalledTimes(1));
    expect(userInvite).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'org-a',
        body: expect.objectContaining({ teams: [{ id: 'team-org-a', name: 'Team of org-a' }] })
      })
    );
  });
});
