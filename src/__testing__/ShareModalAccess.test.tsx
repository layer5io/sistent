import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import ShareModal from '../custom/ShareModal/ShareModal';
import { SistentThemeProvider } from '../theme';

// ESM-only packages jest does not transform; see ShareModalWireContract.test.tsx.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <>{children}</>
}));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => undefined }));
jest.mock('rehype-raw', () => ({ __esModule: true, default: () => undefined }));

jest.setTimeout(20_000);

type ShareModalProps = React.ComponentProps<typeof ShareModal>;

const owner = { id: 'owner-id', firstName: 'Olive', lastName: 'Owner', email: 'olive@example.com' };
const jane = { id: 'jane-id', firstName: 'Jane', lastName: 'Doe', email: 'jane@example.com' };
const platform = { id: 'platform-id', name: 'Platform' };
const design = { id: 'design-id', name: 'My Design', visibility: 'private' };

const REFUSED = { error: { status: 403, data: { error: 'Only the owner may share this design' } } };

const renderModal = async (overrides: Partial<ShareModalProps> = {}) => {
  const props = {
    handleShareModalClose: jest.fn(),
    selectedResource: design,
    dataName: 'design',
    ownerData: owner,
    currentUser: owner,
    fetchAccessActors: jest.fn().mockResolvedValue([owner, jane]),
    handleUpdateVisibility: jest.fn().mockResolvedValue({ error: '' }),
    resourceAccessMutator: jest.fn().mockResolvedValue({}),
    notify: jest.fn(),
    useGetAllUsersQuery: () => ({ data: { data: [] }, isLoading: false }),
    shareableLink: 'https://example.com/design',
    ...overrides
  } as unknown as ShareModalProps;

  const { rerender } = render(
    <SistentThemeProvider>
      <ShareModal {...props} />
    </SistentThemeProvider>
  );
  await screen.findByText('jane@example.com');
  const showDesign = (next: Partial<ShareModalProps>) =>
    rerender(
      <SistentThemeProvider>
        <ShareModal {...props} {...next} />
      </SistentThemeProvider>
    );
  return Object.assign(props, { showDesign });
};

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => (resolve = res));
  return { promise, resolve };
};

const otherDesign = { id: 'other-design-id', name: 'Other Design', visibility: 'private' };

const teamSharing = (withAccess: { id: string; name: string }[] = []) => {
  const getTeams = jest.fn(() => ({ unwrap: () => Promise.resolve({ teams: [platform] }) }));
  return {
    orgID: 'org-id',
    useLazyGetTeamsQuery: () => [getTeams],
    fetchAccessTeams: jest.fn().mockResolvedValue(withAccess)
  };
};

const sentPayload = (props: ShareModalProps) =>
  (props.resourceAccessMutator as jest.Mock).mock.calls[0][0].resourceAccessMappingPayload;

describe('ShareModal access', () => {
  it('says that anyone with the link can view', async () => {
    await renderModal({ selectedResource: { ...design, visibility: 'public' } });
    expect(screen.queryByText('Anyone with the link can view')).not.toBeNull();
  });

  describe('server-reported permissions', () => {
    it.each([
      ['canShare false overrides ownership', { canShare: false }, owner, false],
      ['canEdit false rules out sharing', { canEdit: false }, owner, false],
      ['canShare true allows a non-owner', { canShare: true }, jane, true],
      ['nothing reported falls back to ownership', {}, owner, true],
      ['nothing reported refuses a non-owner', {}, jane, false]
    ])('%s', async (_name, reported, currentUser, allowed) => {
      await renderModal({ selectedResource: { ...design, ...reported }, currentUser });

      expect(screen.queryByPlaceholderText('Add Users') !== null).toBe(allowed);
      expect(screen.queryByRole('button', { name: 'delete' }) !== null).toBe(allowed);
      expect(document.getElementById('share-menu')!.getAttribute('aria-disabled')).toBe(
        allowed ? null : 'true'
      );
    });
  });

  describe('public design with nothing reported', () => {
    const publicDesign = { ...design, visibility: 'public' };

    it('lets a non-owner add people and teams but not revoke access', async () => {
      await renderModal({
        selectedResource: publicDesign,
        currentUser: jane,
        teamSharing: teamSharing([platform])
      });

      await screen.findByText('Platform');
      expect(screen.queryByPlaceholderText('Add Users')).not.toBeNull();
      expect(screen.queryByLabelText('Add Teams')).not.toBeNull();
      expect(screen.queryByRole('button', { name: 'delete' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Remove access for Platform' })).toBeNull();
    });

    it('lets the owner revoke access', async () => {
      await renderModal({ selectedResource: publicDesign, teamSharing: teamSharing([platform]) });

      expect(
        await screen.findByRole('button', { name: 'Remove access for Platform' })
      ).not.toBeNull();
      expect(screen.queryByRole('button', { name: 'delete' })).not.toBeNull();
    });
  });

  it('shows no team controls unless the host enables them', async () => {
    await renderModal();
    expect(screen.queryByRole('button', { name: 'Share with teams' })).toBeNull();
  });

  it('shares with a team and refreshes the teams with access', async () => {
    const teams = teamSharing();
    const props = await renderModal({ teamSharing: teams });

    fireEvent.mouseDown(screen.getByLabelText('Add Teams'));
    fireEvent.click(await screen.findByText('Platform', {}, { timeout: 2000 }));
    teams.fetchAccessTeams.mockResolvedValue([platform]);
    fireEvent.click(screen.getByRole('button', { name: 'Share with teams' }));

    await screen.findByText('Teams with Access');
    expect(sentPayload(props).grantAccess).toEqual([{ actorId: platform.id, actorType: 'team' }]);
  });

  it('removes a team', async () => {
    const teams = teamSharing([platform]);
    const props = await renderModal({ teamSharing: teams });

    const remove = await screen.findByRole('button', { name: 'Remove access for Platform' });
    teams.fetchAccessTeams.mockResolvedValue([]);
    fireEvent.click(remove);

    await waitFor(() => expect(screen.queryByText('Teams with Access')).toBeNull());
    expect(sentPayload(props).revokeAccess).toEqual([{ actorId: platform.id, actorType: 'team' }]);
  });

  describe('with several designs selected', () => {
    const selectedResource = [design, otherDesign];
    const calls = (props: ShareModalProps) =>
      (props.resourceAccessMutator as jest.Mock).mock.calls.map(([arg]) => [
        arg.resourceId,
        arg.resourceAccessMappingPayload.revokeAccess
      ]);

    it.each([
      ['a team', 'Remove access for Platform', { actorId: platform.id, actorType: 'team' }],
      ['a person', 'delete', { actorId: jane.id, actorType: 'user' }]
    ])('removes %s from every design', async (_name, button, actor) => {
      const props = await renderModal({ selectedResource, teamSharing: teamSharing([platform]) });

      fireEvent.click(await screen.findByRole('button', { name: button }));

      await waitFor(() =>
        expect(props.notify).toHaveBeenCalledWith(
          expect.objectContaining({ event_type: 'success' })
        )
      );
      expect(calls(props)).toEqual([
        [design.id, [actor]],
        [otherDesign.id, [actor]]
      ]);
    });

    it('reports a partial failure and keeps the team listed', async () => {
      const teams = teamSharing([platform]);
      const props = await renderModal({
        selectedResource,
        teamSharing: teams,
        resourceAccessMutator: jest.fn().mockResolvedValueOnce({}).mockResolvedValueOnce(REFUSED)
      });

      fireEvent.click(await screen.findByRole('button', { name: 'Remove access for Platform' }));

      await waitFor(() =>
        expect(props.notify).toHaveBeenCalledWith({
          message:
            'An error occurred. Platform may still have access to some designs. Only the owner may share this design',
          event_type: 'error'
        })
      );
      expect(props.notify).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Platform')).not.toBeNull();
    });
  });

  describe('with an empty selection', () => {
    it('does not share with a team', async () => {
      const props = await renderModal({ selectedResource: [], teamSharing: teamSharing() });

      fireEvent.mouseDown(screen.getByLabelText('Add Teams'));
      fireEvent.click(await screen.findByText('Platform', {}, { timeout: 2000 }));
      fireEvent.click(screen.getByRole('button', { name: 'Share with teams' }));

      await waitFor(() =>
        expect(props.notify).toHaveBeenCalledWith({
          message: 'Unable to share design: no design is selected',
          event_type: 'error'
        })
      );
      expect(props.resourceAccessMutator).not.toHaveBeenCalled();
      expect(props.notify).not.toHaveBeenCalledWith(
        expect.objectContaining({ event_type: 'success' })
      );
    });

    it('does not remove a team', async () => {
      const props = await renderModal({
        selectedResource: [],
        teamSharing: teamSharing([platform])
      });

      fireEvent.click(await screen.findByRole('button', { name: 'Remove access for Platform' }));

      await waitFor(() =>
        expect(props.notify).toHaveBeenCalledWith({
          message: 'Unable to revoke access to design: no design is selected',
          event_type: 'error'
        })
      );
      expect(props.resourceAccessMutator).not.toHaveBeenCalled();
      expect(screen.queryByText('Platform')).not.toBeNull();
    });
  });

  it('shows why the server refused to remove access', async () => {
    const props = await renderModal({
      resourceAccessMutator: jest.fn().mockResolvedValue(REFUSED)
    });
    fireEvent.click(screen.getByRole('button', { name: 'delete' }));

    await waitFor(() =>
      expect(props.notify).toHaveBeenCalledWith({
        message: 'Failed to revoke access to design. Only the owner may share this design',
        event_type: 'error'
      })
    );
  });

  describe('after the host selects another design', () => {
    it('drops teams that a slow fetch returns for the previous design', async () => {
      const slow = deferred<{ id: string; name: string }[]>();
      const first = { ...teamSharing(), fetchAccessTeams: jest.fn(() => slow.promise) };
      const modal = await renderModal({ teamSharing: first });

      modal.showDesign({ selectedResource: otherDesign, teamSharing: teamSharing() });
      slow.resolve([platform]);

      await waitFor(() => expect(first.fetchAccessTeams).toHaveBeenCalled());
      await new Promise((res) => setTimeout(res, 50));
      expect(screen.queryByText('Teams with Access')).toBeNull();
    });

    it('does not share teams picked for the previous design', async () => {
      const modal = await renderModal({ teamSharing: teamSharing() });
      fireEvent.mouseDown(screen.getByLabelText('Add Teams'));
      fireEvent.click(await screen.findByText('Platform', {}, { timeout: 2000 }));
      const share = () =>
        screen.getByRole('button', { name: 'Share with teams' }) as HTMLButtonElement;
      expect(share().disabled).toBe(false);

      modal.showDesign({ selectedResource: otherDesign, teamSharing: teamSharing() });

      expect(share().disabled).toBe(true);
    });

    it('hides the teams once the host turns team sharing off', async () => {
      const modal = await renderModal({ teamSharing: teamSharing([platform]) });
      await screen.findByText('Teams with Access');

      modal.showDesign({ teamSharing: undefined });

      expect(screen.queryByText('Teams with Access')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Remove access for Platform' })).toBeNull();
    });
  });

  describe('editors-can-share switch', () => {
    const LABEL = 'People who can edit can also share and change visibility';
    const toggle = () => screen.getByLabelText(LABEL) as HTMLInputElement;

    it.each([
      ['a non-owner', { currentUser: jane, editorsCanShare: true }],
      ['a resource that is not a design', { dataName: 'filter', editorsCanShare: true }],
      ['a bulk selection', { selectedResource: [design], editorsCanShare: true }],
      ['a host that does not pass the setting', {}]
    ])('is hidden for %s', async (_name, overrides) => {
      await renderModal(overrides);
      expect(screen.queryByLabelText(LABEL)).toBeNull();
    });

    it('turns the setting off', async () => {
      const props = await renderModal({ editorsCanShare: true });
      expect(toggle().checked).toBe(true);
      fireEvent.click(toggle());

      await waitFor(() => expect(toggle().checked).toBe(false));
      expect(sentPayload(props).editorsCanShare).toBe(false);
    });

    it('shows the stored value of the next design after a local change', async () => {
      const modal = await renderModal({ editorsCanShare: true });
      fireEvent.click(toggle());
      await waitFor(() => expect(toggle().checked).toBe(false));

      modal.showDesign({ selectedResource: otherDesign, editorsCanShare: true });

      expect(toggle().checked).toBe(true);
    });

    it('does not apply a late answer for the previous design to the next one', async () => {
      const pending = deferred<object>();
      const modal = await renderModal({
        editorsCanShare: true,
        resourceAccessMutator: jest.fn(() => pending.promise)
      });
      fireEvent.click(toggle());

      modal.showDesign({ selectedResource: otherDesign, editorsCanShare: true });
      pending.resolve({});

      await waitFor(() => expect(modal.notify).toHaveBeenCalled());
      expect(toggle().checked).toBe(true);
    });

    it('keeps the next design switchable while the previous one updates', async () => {
      const first = deferred<object>();
      const second = deferred<object>();
      const mutator = jest
        .fn()
        .mockImplementationOnce(() => first.promise)
        .mockImplementationOnce(() => second.promise);
      const modal = await renderModal({ editorsCanShare: true, resourceAccessMutator: mutator });
      fireEvent.click(toggle());
      expect(toggle().disabled).toBe(true);

      modal.showDesign({ selectedResource: otherDesign, editorsCanShare: true });
      expect(toggle().disabled).toBe(false);
      fireEvent.click(toggle());
      expect(toggle().disabled).toBe(true);

      first.resolve({});
      await waitFor(() =>
        expect(modal.notify).toHaveBeenCalledWith({
          message: 'Only the owner can now share design "My Design"',
          event_type: 'success'
        })
      );
      expect(toggle().disabled).toBe(true);

      second.resolve({});
      await waitFor(() => expect(toggle().disabled).toBe(false));
    });

    it('keeps the stored value and shows the reason when the server refuses', async () => {
      const props = await renderModal({
        editorsCanShare: true,
        resourceAccessMutator: jest.fn().mockResolvedValue(REFUSED)
      });
      fireEvent.click(toggle());

      await waitFor(() =>
        expect(props.notify).toHaveBeenCalledWith({
          message:
            'Failed to update who can share design "My Design". Only the owner may share this design',
          event_type: 'error'
        })
      );
      expect(toggle().checked).toBe(true);
    });
  });
});
