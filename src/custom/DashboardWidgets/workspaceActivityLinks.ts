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
  lastOccurrence?: boolean;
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
      targets.push({ text: workspaceName, href: workspaceHref, lastOccurrence: true });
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

const EDGE_PUNCTUATION = new Set(
  ('()[]{}<>"\'`.,;:!?' + '\u201C\u201D\u2018\u2019').split('')
);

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

function wholeTokenSpans(
  description: string,
  text: string
): { start: number; end: number }[] {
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
 * `lastOccurrence` takes the last unmatched span; other targets take an
 * earlier one. Joined segments equal `description`.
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
    const span = pickLast ? spans[spans.length - 1] : spans[0];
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
