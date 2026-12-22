export interface WorkspaceActivityLinkBuilders {
  getUserPath?: (userId: string) => string | undefined;
  getDesignPath?: (designId: string) => string | undefined;
  getWorkspacePath?: (workspaceId: string) => string | undefined;
}

/**
 * Design identity carried on a workspace event. `designId` and `designName`
 * are the DesignEventIdentity keys. `design_id` and `design_name` are the
 * legacy keys readers still accept when the camelCase key is absent. None of
 * these are declared on EventResult in the installed @meshery/schemas 1.3.44,
 * so the shape lives here. Upstream added `metadata` to EventResult in 1.3.116
 * (https://github.com/meshery/schemas/issues/1353) and DesignEventIdentity in
 * 1.3.115; derive from them once sistent moves its schemas dependency there.
 */
export interface WorkspaceActivityDesignMetadata {
  designId?: string;
  design_id?: string;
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
  lastOccurrence?: boolean;
  spanStart?: number;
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
  const designId = nonEmpty(metadata?.designId) ?? nonEmpty(metadata?.design_id);
  return { designId, designName };
}

type ActivityRole = 'user' | 'design' | 'workspace';

interface ActivityTarget extends DescriptionLinkTarget {
  role: ActivityRole;
}

type ActivityPiece =
  | { kind: 'text'; text: string }
  | { kind: 'slot'; slot: ActivityRole | 'other' };

function activityText(value: string): ActivityPiece {
  return { kind: 'text', text: value };
}

function activitySlot(slot: ActivityRole | 'other'): ActivityPiece {
  return { kind: 'slot', slot };
}

// Description formats from meshery-cloud server/handlers/workspaces.go.
// A slot is filled with that role's display text, except `other`, which is
// the team, environment, or view name this widget does not link.
function activityDescriptionTemplates(): ActivityPiece[][] {
  const templates: ActivityPiece[][] = [];
  const kinds = [
    ['team', 'other'],
    ['environment', 'other'],
    ['view', 'other'],
    ['design', 'design']
  ] as const;
  const verbs = [
    ['added', 'to', 'add'],
    ['removed', 'from', 'remove']
  ] as const;
  for (const [kind, middle] of kinds) {
    for (const [past, prep, infinitive] of verbs) {
      templates.push([
        activitySlot('user'),
        activityText(` ${past} ${kind} `),
        activitySlot(middle),
        activityText(` ${prep} workspace `),
        activitySlot('workspace')
      ]);
      templates.push([
        activityText(`failed to ${infinitive} ${kind} `),
        activitySlot(middle),
        activityText(` ${prep} workspace `),
        activitySlot('workspace'),
        activityText(' ('),
        activitySlot('user'),
        activityText(')')
      ]);
    }
  }
  for (const verb of ['created', 'updated', 'deleted'] as const) {
    templates.push([
      activitySlot('user'),
      activityText(` ${verb} workspace `),
      activitySlot('workspace')
    ]);
  }
  for (const verb of ['create', 'update'] as const) {
    templates.push([
      activityText(`unable to ${verb} workspace: `),
      activitySlot('workspace'),
      activityText(' ('),
      activitySlot('user'),
      activityText(')')
    ]);
  }
  templates.push([
    activitySlot('user'),
    activityText(' was refused assignment of platform-provisioned environment '),
    activitySlot('other'),
    activityText(' to workspace '),
    activitySlot('workspace')
  ]);
  return templates;
}

const ACTIVITY_DESCRIPTION_TEMPLATES = activityDescriptionTemplates();

function matchActivityTemplate(
  description: string,
  pieces: readonly ActivityPiece[],
  values: Partial<Record<ActivityRole, string>>
): Partial<Record<ActivityRole, { start: number; end: number }>> | undefined {
  const placed: Partial<Record<ActivityRole, { start: number; end: number }>> = {};
  let cursor = 0;
  for (let index = 0; index < pieces.length; index += 1) {
    const piece = pieces[index];
    if (piece.kind === 'text') {
      if (!description.startsWith(piece.text, cursor)) {
        return undefined;
      }
      cursor += piece.text.length;
      continue;
    }
    const value = piece.slot === 'other' ? undefined : values[piece.slot];
    if (!value) {
      const next = pieces[index + 1];
      if (!next) {
        cursor = description.length;
        continue;
      }
      if (next.kind !== 'text') {
        return undefined;
      }
      const at = description.indexOf(next.text, cursor);
      if (at < cursor) {
        return undefined;
      }
      cursor = at;
      continue;
    }
    if (piece.slot === 'other' || !description.startsWith(value, cursor)) {
      return undefined;
    }
    placed[piece.slot] = { start: cursor, end: cursor + value.length };
    cursor += value.length;
  }
  if (cursor !== description.length) {
    return undefined;
  }
  return placed;
}

function assignTemplateSpans(
  description: string,
  targets: readonly ActivityTarget[],
  values: Partial<Record<ActivityRole, string>>
): DescriptionLinkTarget[] {
  for (const pieces of ACTIVITY_DESCRIPTION_TEMPLATES) {
    const placed = matchActivityTemplate(description, pieces, values);
    if (!placed) {
      continue;
    }
    const bound: DescriptionLinkTarget[] = [];
    for (const target of targets) {
      const span = placed[target.role];
      if (!span || description.slice(span.start, span.end) !== target.text) {
        continue;
      }
      bound.push({
        text: target.text,
        href: target.href,
        spanStart: span.start,
        ...(target.lastOccurrence ? { lastOccurrence: true } : {})
      });
    }
    return bound;
  }
  return targets.map((target) => ({
    text: target.text,
    href: target.href,
    ...(target.lastOccurrence ? { lastOccurrence: true } : {})
  }));
}

/**
 * Display text and href for each reference that can be linked. Identity comes
 * from the structured fields. A reference with no id, no builder path, or no
 * occurrence of its display text is omitted, and the description keeps that
 * text plain. When the description is a workspace event sentence, each target
 * is bound to the span that sentence reserves for it.
 */
export function workspaceActivityLinkTargets(
  activity: WorkspaceActivityLinkSource,
  workspaces: readonly WorkspaceName[],
  linkBuilders: WorkspaceActivityLinkBuilders | undefined
): DescriptionLinkTarget[] {
  if (!linkBuilders) {
    return [];
  }

  const targets: ActivityTarget[] = [];
  const description = activity.description;

  const owner = nonEmpty(activity.owner);
  const userHref = owner ? nonEmpty(linkBuilders.getUserPath?.(owner)) : undefined;
  const userText = userDisplayText(activity);
  if (userHref && userText) {
    targets.push({ text: userText, href: userHref, role: 'user' });
  }

  // The workspace id is `actedUpon`. Its display name is the workspace with
  // that id. When the id is not in the list, or there is no actedUpon, the
  // name stays plain text so the label never points at another workspace.
  const actedUpon = nonEmpty(activity.actedUpon);
  let workspaceName: string | undefined;
  if (actedUpon) {
    const matchedWorkspace = findWorkspace(workspaces, actedUpon);
    workspaceName = nonEmpty(matchedWorkspace?.name);
    const workspaceHref = nonEmpty(linkBuilders.getWorkspacePath?.(actedUpon));
    if (workspaceHref && workspaceName && description.includes(workspaceName)) {
      targets.push({
        text: workspaceName,
        href: workspaceHref,
        lastOccurrence: true,
        role: 'workspace'
      });
    }
  }

  const design = designDisplay(activity.metadata);
  const designHref = design.designId
    ? nonEmpty(linkBuilders.getDesignPath?.(design.designId))
    : undefined;
  if (designHref && design.designName && description.includes(design.designName)) {
    targets.push({ text: design.designName, href: designHref, role: 'design' });
  }

  return assignTemplateSpans(description, targets, {
    user: userText,
    design: design.designName,
    workspace: workspaceName
  });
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

const EDGE_PUNCTUATION = new Set(('()[]{}<>"\'`.,;:!?' + '\u201C\u201D\u2018\u2019').split(''));

function isWhitespace(character: string): boolean {
  return /\s/.test(character);
}

function bareTokenRange(
  description: string,
  tokenStart: number,
  tokenEnd: number
): { start: number; end: number } {
  let start = tokenStart;
  let end = tokenEnd;
  while (start < end && EDGE_PUNCTUATION.has(description[start])) {
    start += 1;
  }
  while (end > start && EDGE_PUNCTUATION.has(description[end - 1])) {
    end -= 1;
  }
  return { start, end };
}

function isWholeTokenSpan(description: string, start: number, end: number): boolean {
  let cursor = start;
  while (cursor > 0 && !isWhitespace(description[cursor - 1])) {
    cursor -= 1;
  }

  let covered = false;
  while (cursor < description.length && cursor < end) {
    while (cursor < description.length && isWhitespace(description[cursor])) {
      cursor += 1;
    }
    if (cursor >= description.length || cursor >= end) {
      break;
    }
    const tokenStart = cursor;
    while (cursor < description.length && !isWhitespace(description[cursor])) {
      cursor += 1;
    }
    const bare = bareTokenRange(description, tokenStart, cursor);
    if (bare.start >= bare.end || bare.end <= start || bare.start >= end) {
      continue;
    }
    if (bare.start < start || bare.end > end) {
      return false;
    }
    covered = true;
  }
  return covered;
}

function wholeTokenSpans(description: string, text: string): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = [];
  let from = 0;
  while (from < description.length) {
    const start = description.indexOf(text, from);
    if (start === -1) {
      break;
    }
    const end = start + text.length;
    if (isWholeTokenSpan(description, start, end)) {
      spans.push({ start, end });
    }
    from = start + 1;
  }
  return spans;
}

function isStrictlyInside(
  inner: { start: number; end: number },
  outer: { start: number; end: number }
): boolean {
  return (
    outer.start <= inner.start &&
    outer.end >= inner.end &&
    outer.end - outer.start > inner.end - inner.start
  );
}

/**
 * Splits `description` into plain text and link segments. Each target is
 * bound to one whole-token span. A longer target wins on overlap, and a
 * shorter name inside a longer token that is not a target stays plain.
 * A target with `spanStart` occupies that span. Otherwise `lastOccurrence`
 * takes the last unmatched span and other targets take an earlier one.
 * Joined segments equal `description`.
 */
export function splitDescriptionIntoSegments(
  description: string,
  links: readonly DescriptionLinkTarget[]
): DescriptionSegment[] {
  const spansForTarget = links.map((link) =>
    link.text.length === 0 || link.href.length === 0 ? [] : wholeTokenSpans(description, link.text)
  );
  const candidates = spansForTarget.flatMap((spans, targetIndex) =>
    spans.map((span) => ({ ...span, targetIndex }))
  );
  const available = candidates.filter(
    (span) => !candidates.some((other) => isStrictlyInside(span, other))
  );

  const chosen: { start: number; end: number; text: string; href: string }[] = [];
  const overlapsChosen = (start: number, end: number) =>
    chosen.some((match) => start < match.end && end > match.start);

  const takeSpan = (targetIndex: number, pickLast: boolean) => {
    const link = links[targetIndex];
    const spans = available
      .filter((span) => span.targetIndex === targetIndex && !overlapsChosen(span.start, span.end))
      .sort((left, right) => left.start - right.start);
    let span: { start: number; end: number } | undefined;
    if (link.spanStart === undefined) {
      span = pickLast ? spans[spans.length - 1] : spans[0];
    } else {
      span = spans.find((candidate) => candidate.start === link.spanStart);
    }
    if (!span) {
      return;
    }
    chosen.push({ start: span.start, end: span.end, text: link.text, href: link.href });
  };

  for (let targetIndex = 0; targetIndex < links.length; targetIndex += 1) {
    if (links[targetIndex].lastOccurrence) {
      takeSpan(targetIndex, true);
    }
  }
  for (let targetIndex = 0; targetIndex < links.length; targetIndex += 1) {
    if (!links[targetIndex].lastOccurrence) {
      takeSpan(targetIndex, false);
    }
  }

  chosen.sort((left, right) => left.start - right.start);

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
