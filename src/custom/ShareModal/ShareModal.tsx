import { CircularProgress, SelectChangeEvent } from '@mui/material';
import startCase from 'lodash/startCase.js';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Avatar,
  Box,
  Button,
  FormControlLabel,
  IconButton,
  List,
  ListItem,
  ListItemAvatar,
  ListItemSecondaryAction,
  ListItemText,
  MenuItem,
  Switch,
  Typography
} from '../../base';
import { VISIBILITY } from '../../constants/constants';
import { ChainIcon, DeleteIcon, LockIcon, PublicIcon } from '../../icons';
import { useTheme } from '../../theme';
import { BLACK, WHITE } from '../../theme/colors';
import { canShareResourceWithNewUsers, canUpdateResourceVisibility } from '../../utils/permissions';
import {
  getUserContactLabel,
  getUserDisplayName,
  getUserIdentifier,
  getUserLabel,
  isSameUser,
  User
} from '../../utils/user';
import { CustomTooltip } from '../CustomTooltip';
import TeamSearchField, {
  type Team,
  type TeamSearchFieldProps
} from '../DashboardWidgets/GettingStartedWidget/TeamSearchField';
import { Modal, ModalBody, ModalButtonSecondary, ModalFooter } from '../Modal';
import UserShareSearch from '../UserSearchField/UserSearchField';
import { getResourceAccessErrorText } from './resourceAccessError';
import {
  buildEditorsCanSharePayload,
  buildGrantAccessPayload,
  buildGrantTeamAccessPayload,
  buildRevokeAccessPayload,
  buildRevokeTeamAccessPayload,
  ResourceAccessMappingPayload
} from './resourceAccessPayload';
import {
  CustomDialogContentText,
  CustomListItemText,
  CustomSelect,
  FormControlWrapper,
  IconButtonWrapper,
  ListWrapper,
  VisibilityIconWrapper
} from './style';

const options = {
  PUBLIC: 'Anyone with the link can view',
  PRIVATE: 'Only people with access can open with the link'
};

const SHARE_MODE = VISIBILITY;

interface AccessListProps {
  accessList: User[];
  ownerData: User;
  /** Omitted when the current user may not revoke access. */
  handleDelete?: (actor: User) => Promise<{ error: string }>;
  hostURL?: string | null;
}

interface AccessListActorProps {
  actor: User;
  isOwner: boolean;
  hostURL?: string | null;
  handleDelete?: (actor: User) => Promise<{ error: string }>;
}

const RemoveAccessButton = ({
  label,
  onRemove
}: {
  label: string;
  onRemove: () => Promise<unknown>;
}) => {
  const theme = useTheme();
  const [isRevoking, setIsRevoking] = useState(false);
  const revokeAccess = async () => {
    setIsRevoking(true);
    try {
      await onRemove();
    } finally {
      setIsRevoking(false);
    }
  };

  if (isRevoking) {
    return <CircularProgress size={24} sx={{ color: theme.palette.icon.default }} />;
  }

  return (
    <CustomTooltip title="Remove Access" placement="top" arrow>
      <IconButton edge="end" aria-label={label} onClick={revokeAccess}>
        <DeleteIcon fill={theme.palette.background.neutral?.default} />
      </IconButton>
    </CustomTooltip>
  );
};

const AccessListActor: React.FC<AccessListActorProps> = ({
  actor: actorData,
  hostURL,
  isOwner,
  handleDelete
}) => {
  const theme = useTheme();

  const openInNewTab = (url: string) => {
    window.open(url, '_blank', 'noreferrer');
  };

  return (
    <ListItem key={getUserLabel(actorData)} style={{ paddingLeft: '0' }}>
      <ListItemAvatar>
        <Avatar
          alt={getUserDisplayName(actorData)}
          src={actorData.avatarUrl}
          // MUI replaced `imgProps` with the `img` slot.
          slotProps={{ img: { referrerPolicy: 'no-referrer' } }}
          onClick={() => {
            if (hostURL) openInNewTab(`${hostURL}/user/${getUserIdentifier(actorData)}`);
          }}
        />
      </ListItemAvatar>
      <ListItemText
        primary={getUserDisplayName(actorData)}
        secondary={getUserContactLabel(actorData)}
        // MUI replaced `secondaryTypographyProps` with the `secondary` slot.
        slotProps={{
          secondary: {
            sx: {
              color: theme.palette.background.neutral?.pressed
            }
          }
        }}
      />
      <ListItemSecondaryAction>
        {isOwner && <div>Owner</div>}

        {!isOwner && handleDelete && (
          <RemoveAccessButton label="delete" onRemove={() => handleDelete(actorData)} />
        )}
      </ListItemSecondaryAction>
    </ListItem>
  );
};

/**
 * Custom component to show users list with delete icon and owner tag
 */
const AccessList: React.FC<AccessListProps> = ({
  accessList,
  ownerData,
  handleDelete,
  hostURL
}: AccessListProps) => {
  return (
    <>
      {accessList.length > 0 && (
        <Typography variant="h6" style={{ marginTop: '0.5rem' }}>
          People with Access
        </Typography>
      )}
      <ListWrapper>
        <List dense>
          {accessList.map((actorData) => (
            <AccessListActor
              hostURL={hostURL}
              key={getUserLabel(actorData)}
              actor={actorData}
              handleDelete={handleDelete}
              isOwner={isSameUser(ownerData, actorData)}
            />
          ))}
        </List>
      </ListWrapper>
    </>
  );
};

interface SelectedResource {
  visibility: string;
  name: string;
  /** Server-computed: whether the current user may edit the resource. */
  canEdit?: boolean;
  /** Server-computed, on single-design reads: whether the current user may share it. */
  canShare?: boolean;
  [key: string]: unknown;
}

type SelectedResources = SelectedResource | SelectedResource[];

export type ResourceAccessArg = {
  resourceType: string;
  resourceId: string | string[];
  resourceAccessMappingPayload: ResourceAccessMappingPayload;
};

export interface ShareModalTeamSharing {
  /** Organization whose teams can be picked. */
  orgID: string;
  useLazyGetTeamsQuery: TeamSearchFieldProps['useLazyGetTeamsQuery'];
  /**
   * Function to fetch the teams that have access. Pass a new function when the
   * selected design changes and keep its identity stable otherwise.
   */
  fetchAccessTeams: () => Promise<Team[]>;
}

/**
 * What the server reports about sharing `resource`, or `undefined` when it
 * reports nothing and the caller has to fall back to the owner check.
 */
const serverSharePermission = (resource: SelectedResource | undefined): boolean | undefined =>
  resource?.canShare ?? (resource?.canEdit === false ? false : undefined);

const getVisibilityErrorDetail = (error: unknown): string => {
  if (typeof error === 'string') {
    return error;
  }

  if (!error || typeof error !== 'object') {
    return '';
  }

  const nestedError = 'error' in error ? error.error : undefined;
  return typeof nestedError === 'string' ? nestedError : '';
};

export interface ShareModalProps {
  /** Function to close the share modal */
  handleShareModalClose: () => void;
  /** The resource(s) that is selected for sharing.*/
  selectedResource: SelectedResources;
  /** The name of the data being shared, like design or filter */
  dataName: string;
  /** Data of the user who owns the resource */
  ownerData: User;
  /** Function to fetch the list of users who have access to the resource */
  fetchAccessActors: () => Promise<User[]>;
  /** Optional URL of the host application. Defaults to `null` if not provided */
  hostURL?: string | null;
  /**
   * Updates the resource's visibility. Return an empty `error` string on success.
   * A nonempty `error` is shown in the failure notification and leaves the displayed
   * visibility unchanged.
   */
  handleUpdateVisibility: (value: string) => Promise<{ error: string }>;
  /**
   * @deprecated Unused - never read. The component defines its own
   * `handleShareWithNewUsers`, which shadows this prop and shares through
   * `resourceAccessMutator`, so a function passed here is never called. Kept
   * optional so hosts that already pass it keep compiling.
   */
  handleShareWithNewUsers?: (newUsers: User[]) => Promise<{ error: string }>;
  /**
   * @deprecated Unused - never read, and it does not gate anything. The
   * component computes `userCanShare` itself from
   * `selectedResource`, `currentUser` and `ownerData`; passing `false` here
   * does not disable sharing.
   */
  canShareWithNewUsers?: boolean;
  /**
   * @deprecated Unused - never read. The component defines its own
   * `handleRevokeAccess`, which shadows this prop and revokes through
   * `resourceAccessMutator`, so a function passed here is never called.
   */
  handleRevokeAccess?: (revokedUsser: User[]) => Promise<{ error: string }>;
  /**
   * @deprecated Unused - never read, and it does not gate anything. Revoke is
   * offered to the owner or an admin unless the server reports otherwise;
   * passing `false` here does not disable revoking.
   */
  canRevokeAccess?: boolean;

  /* eslint-disable @typescript-eslint/no-explicit-any */
  resourceAccessMutator: any;
  notify: ({ message, event_type }: { message: string; event_type: 'success' | 'error' }) => void;

  /* eslint-disable @typescript-eslint/no-explicit-any */
  useGetAllUsersQuery: any;
  shareableLink: string;
  /** Enables sharing with teams. Without it the modal shares with people only. */
  teamSharing?: ShareModalTeamSharing;
  /**
   * The design's stored `metadata.editorsCanShare`. An absent setting means
   * `true`, so pass `metadata.editorsCanShare ?? true`. The design's owner gets
   * a switch to change it; without this prop no switch is shown.
   */
  editorsCanShare?: boolean;
  /**
   * @deprecated Unused - never read. The only link this modal renders is
   * `shareableLink`, and the only host URL it dereferences is `hostURL`.
   */
  mesheryURL?: string;
  currentUser: User;
}

/**
 * ShareModal component allows sharing a resource with specified users and teams
 * and configuring visibility options.
 */
const ShareModal: React.FC<ShareModalProps> = ({
  handleShareModalClose,
  selectedResource,
  dataName,
  ownerData,
  fetchAccessActors,
  hostURL = null,
  currentUser,
  handleUpdateVisibility,
  resourceAccessMutator,
  notify,
  useGetAllUsersQuery,
  shareableLink,
  teamSharing,
  editorsCanShare
}: ShareModalProps): JSX.Element => {
  const theme = useTheme();
  const [openMenu, setMenu] = useState<boolean>(false);
  const [shareUserData, setShareUserData] = useState<User[]>([]);
  // `?? ''` keeps the visibility Select controlled even when a broken
  // caller passes a nullish or empty resource selection.
  const [resourceVisibility, setVisibility] = useState(
    (Array.isArray(selectedResource)
      ? selectedResource[0]?.visibility
      : selectedResource?.visibility) ?? ''
  );
  const [isUpdatingVisibility, setUpdatingVisibility] = useState(false);
  const [teamsWithAccess, setTeamsWithAccess] = useState<Team[]>([]);
  const [teamsToShareWith, setTeamsToShareWith] = useState<Team[]>([]);
  const [isSharingWithTeams, setIsSharingWithTeams] = useState(false);
  const [editorsMayShare, setEditorsMayShare] = useState(editorsCanShare);
  // Ids of the designs whose editors-can-share update is still in flight.
  const [editorsMayShareUpdates, setEditorsMayShareUpdates] = useState<unknown[]>([]);

  // `TeamSearchField` refetches whenever its error handler changes, so the
  // handler stays stable even when the host passes a new `notify` every render.
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const handleTeamSearchError = useCallback((message: string) => {
    notifyRef.current({ message: message || 'Failed to load teams', event_type: 'error' });
  }, []);

  // The prop type requires a resource, but this is a published component with
  // untyped consumers; the access handlers read `.id` off it, so a nullish or
  // empty selection has to be caught before it reaches a payload.
  const hasSelectedResource = Array.isArray(selectedResource)
    ? selectedResource.length > 0
    : Boolean(selectedResource);

  const resources = Array.isArray(selectedResource) ? selectedResource : [selectedResource];

  // Responses that arrive after the host selected another design must not
  // land on the one now shown.
  const singleResourceId = Array.isArray(selectedResource) ? undefined : selectedResource?.id;
  const singleResourceIdRef = useRef(singleResourceId);
  singleResourceIdRef.current = singleResourceId;
  const selectionKey = resources.map((resource) => resource?.id).join(',');

  // The server's answer wins; the owner check covers servers that report none.
  const userCanManageAccess = resources.every(
    (resource) =>
      serverSharePermission(resource) ??
      canUpdateResourceVisibility(resource, currentUser, ownerData)
  );

  const userCanShare = resources.every(
    (resource) =>
      serverSharePermission(resource) ??
      canShareResourceWithNewUsers(resource, currentUser, ownerData)
  );

  const userCanSetEditorsMayShare =
    editorsMayShare !== undefined &&
    dataName === 'design' &&
    !Array.isArray(selectedResource) &&
    hasSelectedResource &&
    isSameUser(ownerData, currentUser);

  const handleCopy = () => {
    navigator.clipboard.writeText(shareableLink);
    notify({
      message: 'Link copied to clipboard',
      event_type: 'success'
    });
  };

  const resourceType = dataName === 'design' ? 'pattern' : dataName;

  const withDetail = (message: string, error: unknown) => {
    const detail = getResourceAccessErrorText(error);
    return detail ? `${message}. ${detail}` : message;
  };

  // Never empty for a failed response: callers treat an empty string as success.
  const failureText = (response: { error?: unknown } | null | undefined) =>
    response?.error ? getResourceAccessErrorText(response.error) || 'Request failed' : '';

  const handleShareWithNewUsers = async (newUsers: User[]) => {
    // Fail fast on records without a usable identifier: an empty actorId
    // would produce an invalid grantAccess payload and a confusing
    // partial-share result.
    if (newUsers.some((user) => !getUserIdentifier(user))) {
      notify({
        message: `Unable to share ${dataName}: a selected user record is missing its identifier`,
        event_type: 'error'
      });
      return { error: 'missing user identifier' };
    }

    return grantAccess(buildGrantAccessPayload(newUsers), newUsers.map(getUserLabel));
  };

  const grantAccess = async (grantPayload: ResourceAccessMappingPayload, recipients: string[]) => {
    if (!hasSelectedResource) {
      notify({
        message: `Unable to share ${dataName}: no ${dataName} is selected`,
        event_type: 'error'
      });
      return { error: 'no resource selected' };
    }

    if (Array.isArray(selectedResource)) {
      const responses = await Promise.all(
        selectedResource.map((resource) =>
          resourceAccessMutator({
            resourceType,
            resourceId: resource.id,
            resourceAccessMappingPayload: grantPayload
          })
        )
      );

      const failure = responses.find((response) => response?.error);
      const hasError = Boolean(failure);

      if (!hasError) {
        notify({
          message: `${dataName}s shared with ${recipients.join(', ')}`,
          event_type: 'success'
        });
      } else {
        notify({
          message: withDetail(
            `An error occurred. Some ${dataName}s may not have been shared`,
            failure.error
          ),
          event_type: 'error'
        });
      }

      return {
        error: hasError ? 'Some resources failed to share' : ''
      };
    }

    const response = await resourceAccessMutator({
      resourceType,
      resourceId: !Array.isArray(selectedResource) ? selectedResource.id : selectedResource[0].id,
      resourceAccessMappingPayload: grantPayload
    });

    if (!response?.error) {
      notify({
        message: `${dataName} shared with ${recipients.join(', ')}`,
        event_type: 'success'
      });
    }

    if (response?.error) {
      notify({
        message: withDetail(`An error occurred. ${dataName} not shared`, response.error),
        event_type: 'error'
      });
    }

    return { error: failureText(response) };
  };

  const handleRevokeAccess = async (revokedUsers: User[]) => {
    // Same guard as sharing: never issue a revokeAccess entry with an
    // empty actorId.
    if (revokedUsers.some((user) => !getUserIdentifier(user))) {
      notify({
        message: `Unable to revoke access to ${dataName}: the user record is missing its identifier`,
        event_type: 'error'
      });
      return { error: 'missing user identifier' };
    }

    return revokeAccess(buildRevokeAccessPayload(revokedUsers), revokedUsers.map(getUserLabel));
  };

  const revokeAccess = async (revokePayload: ResourceAccessMappingPayload, revokees: string[]) => {
    if (!hasSelectedResource) {
      notify({
        message: `Unable to revoke access to ${dataName}: no ${dataName} is selected`,
        event_type: 'error'
      });
      return { error: 'no resource selected' };
    }

    const isBulk = Array.isArray(selectedResource);
    const responses = await Promise.all(
      resources.map((resource) =>
        resourceAccessMutator({
          resourceType,
          resourceId: resource.id,
          resourceAccessMappingPayload: revokePayload
        })
      )
    );
    const failure = responses.find((response) => response?.error);

    if (!failure) {
      notify({
        message: `Access to ${dataName}${isBulk ? 's' : ''} revoked for ${revokees.join(', ')}`,
        event_type: 'success'
      });
    } else {
      notify({
        message: withDetail(
          isBulk
            ? `An error occurred. ${revokees.join(', ')} may still have access to some ${dataName}s`
            : `Failed to revoke access to ${dataName}`,
          failure.error
        ),
        event_type: 'error'
      });
    }

    return { error: failureText(failure) };
  };

  const handleDelete = async (actor: User) => handleRevokeAccess([actor]);

  const handleShareWithTeams = async () => {
    setIsSharingWithTeams(true);
    try {
      const { error } = await grantAccess(
        buildGrantTeamAccessPayload(teamsToShareWith),
        teamsToShareWith.map((team) => team.name)
      );
      if (!error) {
        setTeamsToShareWith([]);
        await loadTeamsWithAccess();
      }
    } finally {
      setIsSharingWithTeams(false);
    }
  };

  const handleRemoveTeam = async (team: Team) => {
    const { error } = await revokeAccess(buildRevokeTeamAccessPayload([team]), [team.name]);
    if (!error) await loadTeamsWithAccess();
  };

  const handleEditorsMayShareChange = async (_: React.ChangeEvent, checked: boolean) => {
    if (Array.isArray(selectedResource)) return;
    const { id, name } = selectedResource;
    setEditorsMayShareUpdates((pending) => [...pending, id]);
    try {
      const response = await resourceAccessMutator({
        resourceType,
        resourceId: id,
        resourceAccessMappingPayload: buildEditorsCanSharePayload(checked)
      });
      if (response?.error) {
        notify({
          message: withDetail(
            `Failed to update who can share ${dataName} "${name}"`,
            response.error
          ),
          event_type: 'error'
        });
        return;
      }
      if (singleResourceIdRef.current === id) setEditorsMayShare(checked);
      notify({
        message: checked
          ? `People who can edit ${dataName} "${name}" can now share it`
          : `Only the owner can now share ${dataName} "${name}"`,
        event_type: 'success'
      });
    } finally {
      setEditorsMayShareUpdates((pending) => pending.filter((pendingId) => pendingId !== id));
    }
  };

  const updateVisibility = async (event: SelectChangeEvent<unknown>) => {
    const value = event.target.value as string;

    if (value === resourceVisibility) {
      return;
    }

    try {
      setUpdatingVisibility(true);
      const { error } = await handleUpdateVisibility(value);

      if (error) {
        const detail = getVisibilityErrorDetail(error);
        notify({
          message: detail
            ? `Failed to update visibility. ${detail}`
            : 'Failed to update visibility.',
          event_type: 'error'
        });
        return;
      }

      setVisibility(value);
      notify({
        message: Array.isArray(selectedResource)
          ? `${startCase(dataName)}s (${selectedResource.length}) are now ${value}`
          : `${startCase(dataName)} '${selectedResource.name}' is now ${value}`,
        event_type: 'success'
      });
    } finally {
      setUpdatingVisibility(false);
    }
  };

  const handleMenuClose = () => setMenu(false);

  useEffect(() => {
    const fetchActors = async () => {
      const actors = await fetchAccessActors();
      setShareUserData(actors);
    };
    fetchActors();
  }, [fetchAccessActors]);

  const fetchAccessTeams = teamSharing?.fetchAccessTeams;
  // The host passes a new `fetchAccessTeams` for each design, so a response
  // from a replaced one belongs to another design and is dropped.
  const currentFetchAccessTeams = useRef(fetchAccessTeams);
  currentFetchAccessTeams.current = fetchAccessTeams;
  const loadTeamsWithAccess = useCallback(async () => {
    if (!fetchAccessTeams) return;
    try {
      const teams = await fetchAccessTeams();
      if (currentFetchAccessTeams.current === fetchAccessTeams) setTeamsWithAccess(teams ?? []);
    } catch (error) {
      if (currentFetchAccessTeams.current === fetchAccessTeams) {
        handleTeamSearchError(getResourceAccessErrorText(error));
      }
    }
  }, [fetchAccessTeams, handleTeamSearchError]);

  useEffect(() => {
    setTeamsWithAccess([]);
    loadTeamsWithAccess();
  }, [loadTeamsWithAccess]);

  useEffect(() => setEditorsMayShare(editorsCanShare), [editorsCanShare, singleResourceId]);

  // Teams picked for one selection must not be shared with the next.
  useEffect(() => setTeamsToShareWith([]), [selectionKey, teamSharing?.orgID]);

  const useTeamSearchNotifications = useCallback(
    () => ({ handleError: handleTeamSearchError }),
    [handleTeamSearchError]
  );

  return (
    <div style={{ marginBottom: '1rem' }}>
      <Modal
        open={true}
        closeModal={handleShareModalClose}
        title={
          Array.isArray(selectedResource)
            ? `Share ${selectedResource.length} ${dataName}s`
            : `Share ${dataName} "${selectedResource?.name}"`
        }
      >
        <ModalBody>
          {userCanShare && (
            <UserShareSearch
              usersData={shareUserData}
              shareWithNewUsers={handleShareWithNewUsers}
              useGetAllUsersQuery={useGetAllUsersQuery}
            />
          )}

          {userCanShare && teamSharing && (
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, marginTop: '1rem' }}>
              <Box sx={{ flexGrow: 1 }}>
                <TeamSearchField
                  teamsData={teamsToShareWith}
                  setTeamsData={setTeamsToShareWith}
                  excludedTeams={teamsWithAccess}
                  label="Add Teams"
                  orgID={teamSharing.orgID}
                  disabled={isSharingWithTeams}
                  useLazyGetTeamsQuery={teamSharing.useLazyGetTeamsQuery}
                  useNotificationHandlers={useTeamSearchNotifications}
                />
              </Box>
              <Button
                variant="contained"
                aria-label="Share with teams"
                sx={{ marginTop: '0.75rem' }}
                onClick={handleShareWithTeams}
                disabled={isSharingWithTeams || teamsToShareWith.length === 0}
              >
                Share
              </Button>
            </Box>
          )}

          <AccessList
            accessList={shareUserData}
            ownerData={ownerData}
            handleDelete={userCanManageAccess ? handleDelete : undefined}
            hostURL={hostURL}
          />

          {teamsWithAccess.length > 0 && (
            <>
              <Typography variant="h6" style={{ marginTop: '0.5rem' }}>
                Teams with Access
              </Typography>
              <ListWrapper>
                <List dense>
                  {teamsWithAccess.map((team) => (
                    <ListItem key={team.id} style={{ paddingLeft: '0' }}>
                      <ListItemText primary={team.name} />
                      {userCanManageAccess && (
                        <ListItemSecondaryAction>
                          <RemoveAccessButton
                            label={`Remove access for ${team.name}`}
                            onRemove={() => handleRemoveTeam(team)}
                          />
                        </ListItemSecondaryAction>
                      )}
                    </ListItem>
                  ))}
                </List>
              </ListWrapper>
            </>
          )}

          {!Array.isArray(selectedResource) && resourceVisibility !== 'published' && (
            <>
              <CustomListItemText>
                <Typography variant="h6">General Access</Typography>
              </CustomListItemText>
              <CustomDialogContentText>
                <FormControlWrapper size="small">
                  <div style={{ display: 'flex', justifyContent: 'start', alignItems: 'center' }}>
                    <VisibilityIconWrapper>
                      {isUpdatingVisibility && <CircularProgress size={24} />}

                      {!isUpdatingVisibility && resourceVisibility === SHARE_MODE.PUBLIC && (
                        <PublicIcon
                          width={24}
                          height={24}
                          fill={theme.palette.icon.default}
                          stroke={theme.palette.mode === 'dark' ? WHITE : BLACK}
                        />
                      )}

                      {!isUpdatingVisibility && resourceVisibility == SHARE_MODE.PRIVATE && (
                        <LockIcon
                          width={24}
                          height={24}
                          fill={theme.palette.icon.default}
                          stroke={theme.palette.mode === 'dark' ? WHITE : BLACK}
                        />
                      )}
                    </VisibilityIconWrapper>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <CustomSelect
                        variant="outlined"
                        value={resourceVisibility}
                        labelId="share-menu-select"
                        id="share-menu"
                        open={openMenu}
                        onClose={handleMenuClose}
                        onOpen={() => setMenu(true)}
                        onChange={updateVisibility}
                        disabled={!userCanManageAccess || isUpdatingVisibility}
                      >
                        {Object.values(SHARE_MODE).map((option) => (
                          <MenuItem
                            key={option}
                            selected={option === resourceVisibility}
                            value={option}
                          >
                            {option.charAt(0).toUpperCase() + option.slice(1)}
                          </MenuItem>
                        ))}
                      </CustomSelect>
                      <Typography
                        sx={{
                          color: theme.palette.background.neutral?.pressed
                        }}
                        component="span"
                        variant="body2"
                      >
                        {resourceVisibility === SHARE_MODE.PRIVATE
                          ? options.PRIVATE
                          : options.PUBLIC}
                      </Typography>
                    </div>
                  </div>
                </FormControlWrapper>
              </CustomDialogContentText>
            </>
          )}

          {userCanSetEditorsMayShare && (
            <FormControlLabel
              sx={{ marginTop: '0.75rem' }}
              control={
                <Switch
                  checked={editorsMayShare}
                  disabled={editorsMayShareUpdates.includes(singleResourceId)}
                  onChange={handleEditorsMayShareChange}
                />
              }
              label="People who can edit can also share and change visibility"
            />
          )}
        </ModalBody>

        <ModalFooter
          variant="filled"
          helpText="You can share your designs or designs for which you have permission to share with other members of your organization and teams, and you can control access permissions. [Learn More](https://docs.layer5.io/kanvas/designer/share-resource)"
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'end',
              gap: '1rem'
            }}
          >
            <ModalButtonSecondary
              variant="outlined"
              onClick={handleCopy}
              style={{ marginRight: '1rem', padding: '7px 16px' }}
            >
              <IconButtonWrapper>
                <ChainIcon width="24" height="24" fill={theme.palette.text.constant?.white} />
              </IconButtonWrapper>
              <Typography>Copy Link</Typography>
            </ModalButtonSecondary>
          </div>
        </ModalFooter>
      </Modal>
    </div>
  );
};

export default ShareModal;
