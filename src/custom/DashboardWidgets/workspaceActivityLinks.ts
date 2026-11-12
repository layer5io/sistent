export interface WorkspaceActivityLinkBuilders {
  getUserPath?: (userId: string) => string | undefined;
  getDesignPath?: (designId: string) => string | undefined;
  getWorkspacePath?: (workspaceId: string) => string | undefined;
}

/**
 * Design identity carried on a workspace event. `designId` and `designName`
 * are the DesignEventIdentity keys. `design_name` is the legacy key readers
 * still accept. None of these are declared on EventResult in the installed
 * @meshery/schemas, so the shape lives here until the construct gains them.
 */
export interface WorkspaceActivityDesignMetadata {
  designId?: string;
  designName?: string;
  design_name?: string;
}

interface WorkspaceActivityLinkSource {
  description: string;
  owner?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  actedUpon?: string;
  metadata?: WorkspaceActivityDesignMetadata;
}

interface WorkspaceName {
  id: string;
  name: string;
}

export interface DescriptionLinkTarget {
  text: string;
  href: string;
}

export type DescriptionSegment =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; href: string };

function nonEmpty(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function userDisplayText(activity: WorkspaceActivityLinkSource): string | undefined {
  const description = activity.description;
  const email = nonEmpty(activity.email);
  if (email && description.includes(email)) {
    return email;
  }
  const fullName = [activity.firstName, activity.lastName]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter((part) => part.length > 0)
    .join(' ');
  if (fullName.length > 0 && description.includes(fullName)) {
    return fullName;
  }
  return undefined;
}

function designDisplay(metadata: WorkspaceActivityDesignMetadata | undefined): {
  designId?: string;
  designName?: string;
} {
  const designName = nonEmpty(metadata?.designName) ?? nonEmpty(metadata?.design_name);
  const designId = nonEmpty(metadata?.designId);
  return { designId, designName };
}

/**
 * Display text and href for each reference that can be linked. Identity comes
 * from the structured fields. A reference with no id, no builder path, or no
 * occurrence of its display text is omitted, and the description keeps that
 * text plain.
 */
export function workspaceActivityLinkTargets(
  activity: WorkspaceActivityLinkSource,
  workspaces: readonly WorkspaceName[],
  selectedWorkspace: string,
  linkBuilders: WorkspaceActivityLinkBuilders | undefined
): DescriptionLinkTarget[] {
  if (!linkBuilders) {
    return [];
  }

  const targets: DescriptionLinkTarget[] = [];
  const description = activity.description;

  const owner = nonEmpty(activity.owner);
  const userHref = owner ? nonEmpty(linkBuilders.getUserPath?.(owner)) : undefined;
  const userText = userHref ? userDisplayText(activity) : undefined;
  if (userHref && userText) {
    targets.push({ text: userText, href: userHref });
  }

  // The workspace id is `actedUpon`. Its display name is the workspace with
  // that id, or the selected workspace when the id is not in the list. With
  // no actedUpon there is no workspace id, so the name stays plain text.
  const actedUpon = nonEmpty(activity.actedUpon);
  if (actedUpon) {
    const matchedWorkspace = findWorkspace(workspaces, actedUpon);
    const selected = workspaces.find((workspace) => workspace.id === selectedWorkspace);
    const workspaceName = nonEmpty(matchedWorkspace?.name) ?? nonEmpty(selected?.name);
    const workspaceHref = nonEmpty(linkBuilders.getWorkspacePath?.(actedUpon));
    if (workspaceHref && workspaceName && description.includes(workspaceName)) {
      targets.push({ text: workspaceName, href: workspaceHref });
    }
  }

  const design = designDisplay(activity.metadata);
  const designHref = design.designId
    ? nonEmpty(linkBuilders.getDesignPath?.(design.designId))
    : undefined;
  if (designHref && design.designName && description.includes(design.designName)) {
    targets.push({ text: design.designName, href: designHref });
  }

  return targets;
}

function findWorkspace(
  workspaces: readonly WorkspaceName[],
  id: string | undefined
): WorkspaceName | undefined {
  const workspaceId = nonEmpty(id);
  if (!workspaceId) {
    return undefined;
  }
  return workspaces.find((workspace) => workspace.id === workspaceId);
}

/**
 * Splits `description` into plain text and link segments. Each target is
 * matched literally. A longer target wins when two overlap. Text that matches
 * nothing is returned unchanged, and the joined segments equal `description`.
 */
export function splitDescriptionIntoSegments(
  description: string,
  links: readonly DescriptionLinkTarget[]
): DescriptionSegment[] {
  const matches: { start: number; end: number; text: string; href: string }[] = [];

  for (const link of links) {
    if (link.text.length === 0 || link.href.length === 0) {
      continue;
    }
    let from = 0;
    while (from <= description.length) {
      const start = description.indexOf(link.text, from);
      if (start === -1) {
        break;
      }
      matches.push({
        start,
        end: start + link.text.length,
        text: link.text,
        href: link.href
      });
      from = start + link.text.length;
    }
  }

  matches.sort(
    (left, right) => left.start - right.start || right.end - right.start - (left.end - left.start)
  );

  const chosen: typeof matches = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start < cursor) {
      continue;
    }
    chosen.push(match);
    cursor = match.end;
  }

  const segments: DescriptionSegment[] = [];
  let index = 0;
  for (const match of chosen) {
    if (match.start > index) {
      segments.push({ kind: 'text', text: description.slice(index, match.start) });
    }
    segments.push({ kind: 'link', text: match.text, href: match.href });
    index = match.end;
  }
  if (index < description.length || segments.length === 0) {
    segments.push({ kind: 'text', text: description.slice(index) });
  }
  return segments;
}
