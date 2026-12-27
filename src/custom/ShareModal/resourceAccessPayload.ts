import type { components as DesignComponents } from '@meshery/schemas/constructs/v1beta3/design/Design';
import { User, getUserIdentifier, getUserLabel } from '../../utils/user';

/**
 * The wire contract for `POST /api/resource/{resourceType}/share/{resourceId}`,
 * aliased from `@meshery/schemas` so a rename there is a compile error here.
 * The server drops a key it does not know and still answers 200, so a stale key
 * name is a share that reports success and grants nothing.
 *
 * `src/__testing__/resourceAccessPayload.test.ts` pins the literal key names.
 */
export type ResourceAccessActor = DesignComponents['schemas']['Actor'];

export type ResourceAccessMappingPayload =
  DesignComponents['schemas']['ResourceAccessMappingPayload'];

/**
 * Thrown by {@link toResourceAccessActors} for records whose identifier cannot
 * be resolved. {@link ResourceAccessActorError.actors} carries the offending
 * records so a caller can name them back to the user.
 */
export class ResourceAccessActorError extends Error {
  readonly actors: User[];

  constructor(actors: User[]) {
    const labels = actors.map((actor) => getUserLabel(actor) || '<unidentifiable record>');
    super(`Cannot build a resource access payload: ${labels.join(', ')} has no identifier`);
    this.name = 'ResourceAccessActorError';
    this.actors = actors;
  }
}

/**
 * Maps user records onto share actors, resolving each identifier through the
 * canonical-then-legacy fallback in {@link getUserIdentifier}.
 *
 * Records that resolve to no identifier are rejected here rather than emitted
 * as `actorId: ''`. The server's `models.Actor.ActorId` is `core.Uuid`, i.e.
 * gofrs `uuid.UUID`, whose `UnmarshalText` rejects a zero-length string, so an
 * empty `actorId` fails `HandleResourceShare`'s `json.Unmarshal` and takes the
 * whole request down with a 400 - every other actor in the batch included.
 *
 * @throws {ResourceAccessActorError} when any record has no identifier.
 */
export const toResourceAccessActors = (users: User[]): ResourceAccessActor[] => {
  const unidentifiable = users.filter((user) => !getUserIdentifier(user));
  if (unidentifiable.length > 0) throw new ResourceAccessActorError(unidentifiable);

  return users.map((user) => ({ actorId: getUserIdentifier(user), actorType: 'user' }));
};

/** Maps team records onto share actors. */
export const toTeamAccessActors = (teams: { id: string }[]): ResourceAccessActor[] =>
  teams.map((team) => ({ actorId: team.id, actorType: 'team' }));

/**
 * Payload that grants `users` access and notifies them.
 *
 * @throws {ResourceAccessActorError} when any record has no identifier.
 */
export const buildGrantAccessPayload = (users: User[]): ResourceAccessMappingPayload => ({
  grantAccess: toResourceAccessActors(users),
  revokeAccess: [],
  notifyUsers: true
});

/**
 * Payload that revokes `users`' access and notifies them.
 *
 * @throws {ResourceAccessActorError} when any record has no identifier.
 */
export const buildRevokeAccessPayload = (users: User[]): ResourceAccessMappingPayload => ({
  grantAccess: [],
  revokeAccess: toResourceAccessActors(users),
  notifyUsers: true
});

/** Payload that grants every member of `teams` access and notifies them. */
export const buildGrantTeamAccessPayload = (
  teams: { id: string }[]
): ResourceAccessMappingPayload => ({
  grantAccess: toTeamAccessActors(teams),
  revokeAccess: [],
  notifyUsers: true
});

/** Payload that revokes `teams`' access and notifies them. */
export const buildRevokeTeamAccessPayload = (
  teams: { id: string }[]
): ResourceAccessMappingPayload => ({
  grantAccess: [],
  revokeAccess: toTeamAccessActors(teams),
  notifyUsers: true
});

/**
 * Payload that sets whether people who can edit a design may also share it.
 * The server refuses it for anything but a design, and from anyone but the
 * design's owner or a provider administrator.
 */
export const buildEditorsCanSharePayload = (
  editorsCanShare: boolean
): ResourceAccessMappingPayload => ({
  grantAccess: [],
  revokeAccess: [],
  notifyUsers: false,
  editorsCanShare
});
