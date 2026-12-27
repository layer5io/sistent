import ShareModal from './ShareModal';

export {
  ResourceAccessActorError,
  buildEditorsCanSharePayload,
  buildGrantAccessPayload,
  buildGrantTeamAccessPayload,
  buildRevokeAccessPayload,
  buildRevokeTeamAccessPayload,
  toResourceAccessActors,
  toTeamAccessActors,
  type ResourceAccessActor,
  type ResourceAccessMappingPayload
} from './resourceAccessPayload';
export type { ResourceAccessArg, ShareModalProps, ShareModalTeamSharing } from './ShareModal';
export { ShareModal };
