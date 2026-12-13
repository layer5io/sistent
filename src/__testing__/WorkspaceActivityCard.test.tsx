import { act, render, screen } from '@testing-library/react';
import moment from 'moment';
import React from 'react';
import type { WorkspaceActivityLinkBuilders } from '../custom/DashboardWidgets';
import WorkspaceActivityCard from '../custom/DashboardWidgets/WorkspaceActivityWidget';
import { splitDescriptionIntoSegments } from '../custom/DashboardWidgets/workspaceActivityLinks';
import { SistentThemeProvider } from '../theme';

// WorkspaceActivityCard -> CustomTooltip -> Markdown -> react-markdown (ESM-only)
// is excluded by jest's transformIgnorePatterns allowlist, so those leaves are stubbed.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => {} }));
jest.mock('rehype-raw', () => ({ __esModule: true, default: () => {} }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const DESIGN_ID = '22222222-2222-4222-8222-222222222222';
const WORKSPACE_ID = '33333333-3333-4333-8333-333333333333';
const CREATED_AT = '2026-03-04T15:04:00.000Z';

const linkBuilders: WorkspaceActivityLinkBuilders = {
  getUserPath: (userId) => `/users/${userId}`,
  getDesignPath: (designId) => `/designs/${designId}`,
  getWorkspacePath: (workspaceId) => `/workspaces/${workspaceId}`
};

const workspaces = [{ id: WORKSPACE_ID, name: 'Platform' }];

const renderCard = (props: Partial<React.ComponentProps<typeof WorkspaceActivityCard>> = {}) =>
  render(
    <SistentThemeProvider>
      <WorkspaceActivityCard
        selectedWorkspace={WORKSPACE_ID}
        handleWorkspaceChange={() => undefined}
        activities={[]}
        workspaces={workspaces}
        isEventsLoading={false}
        workspacePagePath="/workspaces"
        {...props}
      />
    </SistentThemeProvider>
  );

const activityList = (container: HTMLElement): HTMLElement => {
  const list = container.querySelector('ul');
  if (!list) {
    throw new Error('activity list missing');
  }
  return list;
};

const rowText = (description: string) => `${moment(CREATED_AT).format('MMM D')}: ${description}`;

describe('splitDescriptionIntoSegments', () => {
  it('keeps the description intact when nothing matches', () => {
    const description = 'ada@example.com published Checkout in Platform';
    const segments = splitDescriptionIntoSegments(description, [
      { text: 'Missing', href: '/missing' }
    ]);
    expect(segments).toEqual([{ kind: 'text', text: description }]);
  });

  it('splits matched display text into links and leaves the rest as text', () => {
    const description = 'ada@example.com published Checkout in Platform';
    const segments = splitDescriptionIntoSegments(description, [
      { text: 'Checkout', href: '/designs/1' },
      { text: 'ada@example.com', href: '/users/1' },
      { text: 'Platform', href: '/workspaces/1' }
    ]);
    expect(segments.map((segment) => segment.text).join('')).toBe(description);
    expect(segments).toEqual([
      { kind: 'link', text: 'ada@example.com', href: '/users/1' },
      { kind: 'text', text: ' published ' },
      { kind: 'link', text: 'Checkout', href: '/designs/1' },
      { kind: 'text', text: ' in ' },
      { kind: 'link', text: 'Platform', href: '/workspaces/1' }
    ]);
  });

  it('prefers the longer overlapping display text', () => {
    const segments = splitDescriptionIntoSegments('opened Platform Design', [
      { text: 'Platform', href: '/workspaces/1' },
      { text: 'Platform Design', href: '/designs/1' }
    ]);
    expect(segments).toEqual([
      { kind: 'text', text: 'opened ' },
      { kind: 'link', text: 'Platform Design', href: '/designs/1' }
    ]);
  });

  it('keeps the longer target when the shorter name would take the last occurrence', () => {
    const segments = splitDescriptionIntoSegments('opened Platform Design', [
      { text: 'Platform', href: '/workspaces/1', lastOccurrence: true },
      { text: 'Platform Design', href: '/designs/1' }
    ]);
    expect(segments).toEqual([
      { kind: 'text', text: 'opened ' },
      { kind: 'link', text: 'Platform Design', href: '/designs/1' }
    ]);
  });

  it('binds a repeated name to one whole-token span', () => {
    const description = 'Checkout then Checkout';
    const segments = splitDescriptionIntoSegments(description, [
      { text: 'Checkout', href: '/designs/1' }
    ]);
    expect(segments).toEqual([
      { kind: 'link', text: 'Checkout', href: '/designs/1' },
      { kind: 'text', text: ' then Checkout' }
    ]);
  });

  it('gives the last occurrence to the workspace and an earlier one to the design', () => {
    const description = 'added design Platform to workspace Platform';
    const segments = splitDescriptionIntoSegments(description, [
      { text: 'Platform', href: '/workspaces/1', lastOccurrence: true },
      { text: 'Platform', href: '/designs/1' }
    ]);
    expect(segments).toEqual([
      { kind: 'text', text: 'added design ' },
      { kind: 'link', text: 'Platform', href: '/designs/1' },
      { kind: 'text', text: ' to workspace ' },
      { kind: 'link', text: 'Platform', href: '/workspaces/1' }
    ]);
  });

  it('leaves a team name plain when it only shares a leading word with the workspace', () => {
    const description = 'ada@example.com added team Platform Engineering to workspace Platform';
    const segments = splitDescriptionIntoSegments(description, [
      { text: 'ada@example.com', href: '/users/1' },
      { text: 'Platform', href: '/workspaces/1', lastOccurrence: true }
    ]);
    expect(segments).toEqual([
      { kind: 'link', text: 'ada@example.com', href: '/users/1' },
      { kind: 'text', text: ' added team Platform Engineering to workspace ' },
      { kind: 'link', text: 'Platform', href: '/workspaces/1' }
    ]);
  });

  it('does not link a shorter name inside a longer token that is not a target', () => {
    const description = 'xxada@example.com added design SuperCheckout in Platform-Engineering';
    const segments = splitDescriptionIntoSegments(description, [
      { text: 'ada@example.com', href: '/users/1' },
      { text: 'Checkout', href: '/designs/1' },
      { text: 'Platform', href: '/workspaces/1', lastOccurrence: true }
    ]);
    expect(segments).toEqual([{ kind: 'text', text: description }]);
  });
});

describe('WorkspaceActivityCard links', () => {
  const description = 'ada@example.com published Checkout in Platform';

  const activity = {
    createdAt: CREATED_AT,
    description,
    owner: USER_ID,
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    actedUpon: WORKSPACE_ID,
    metadata: { designId: DESIGN_ID, designName: 'Checkout' }
  };

  it('links the design, user, and workspace with the builder hrefs', () => {
    const { container } = renderCard({ activities: [activity], linkBuilders });
    const list = activityList(container);
    const anchors = [...list.querySelectorAll('a')];

    expect(list.textContent).toBe(rowText(description));
    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/users/${USER_ID}`],
      ['Checkout', `/designs/${DESIGN_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`]
    ]);

    for (const id of [USER_ID, DESIGN_ID, WORKSPACE_ID]) {
      expect(list.textContent).not.toContain(id);
    }

    const userLink = anchors[0];
    act(() => {
      userLink.focus();
    });
    expect(document.activeElement).toBe(userLink);
    expect(window.getComputedStyle(userLink).cursor).toBe('pointer');
    const row = userLink.closest('.MuiListItem-root');
    expect(row).not.toBeNull();
    expect(window.getComputedStyle(row as HTMLElement).cursor).toBe('default');
  });

  it('leaves the design plain when it has no id and still links the user and workspace', () => {
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          metadata: { designName: 'Checkout' }
        }
      ]
    });
    const list = activityList(container);
    const anchors = [...list.querySelectorAll('a')];

    expect(anchors.map((anchor) => anchor.textContent)).toEqual(['ada@example.com', 'Platform']);
    expect(list.textContent).toContain('Checkout');
    expect(list.textContent).not.toContain(DESIGN_ID);
  });

  it('renders the description as plain text when linkBuilders is absent', () => {
    const { container } = renderCard({ activities: [activity] });
    const list = activityList(container);

    expect(list.querySelector('a')).toBeNull();
    expect(list.textContent).toBe(rowText(description));
  });

  it('links the user by email when the description contains both the email and the full name', () => {
    const withBoth = 'Ada Lovelace (ada@example.com) published Checkout in Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [{ ...activity, description: withBoth }]
    });
    const list = activityList(container);
    const anchors = [...list.querySelectorAll('a')];

    expect(anchors.map((anchor) => anchor.textContent)).toContain('ada@example.com');
    expect(anchors.map((anchor) => anchor.textContent)).not.toContain('Ada Lovelace');
    expect(
      anchors.find((anchor) => anchor.textContent === 'ada@example.com')?.getAttribute('href')
    ).toBe(`/users/${USER_ID}`);
    expect(list.textContent).toContain('Ada Lovelace');
  });

  it('links the user by full name when the email is not in the description', () => {
    const byName = 'Ada Lovelace published Checkout in Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [{ ...activity, description: byName }]
    });
    const list = activityList(container);
    const userLink = [...list.querySelectorAll('a')].find(
      (anchor) => anchor.textContent === 'Ada Lovelace'
    );

    expect(userLink?.getAttribute('href')).toBe(`/users/${USER_ID}`);
    expect(list.textContent).not.toContain('ada@example.com');
    expect(list.textContent).not.toContain(USER_ID);
  });

  it('keeps the workspace name plain when actedUpon is not in the list', () => {
    const otherId = '55555555-5555-4555-8555-555555555555';
    const { container } = renderCard({
      linkBuilders,
      activities: [{ ...activity, actedUpon: otherId }]
    });
    const list = activityList(container);
    const anchorTexts = [...list.querySelectorAll('a')].map((anchor) => anchor.textContent);

    expect(anchorTexts).not.toContain('Platform');
    expect(list.textContent).toBe(rowText(description));
    expect(list.textContent).not.toContain(otherId);
  });

  it('links a shared design and workspace name on different occurrences', () => {
    const description = 'ada@example.com added design Platform to workspace Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          description,
          metadata: { designId: DESIGN_ID, designName: 'Platform' }
        }
      ]
    });
    const list = activityList(container);
    const anchors = [...list.querySelectorAll('a')];

    expect(list.textContent).toBe(rowText(description));
    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/users/${USER_ID}`],
      ['Platform', `/designs/${DESIGN_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`]
    ]);
  });

  it('links the workspace at its last whole token when a team name contains that word', () => {
    const description = 'ada@example.com added team Platform Engineering to workspace Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [{ ...activity, description, metadata: {} }]
    });
    const list = activityList(container);
    const anchors = [...list.querySelectorAll('a')];

    expect(list.textContent).toBe(rowText(description));
    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/users/${USER_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`]
    ]);
    expect(anchors[1].previousSibling?.textContent).toContain('Platform Engineering');
  });

  it('does not link a workspace name inside a longer environment or view token', () => {
    const description =
      'ada@example.com added environment Platform-Engineering to workspace Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [{ ...activity, description, metadata: {} }]
    });
    const list = activityList(container);
    const anchors = [...list.querySelectorAll('a')];

    expect(list.textContent).toBe(rowText(description));
    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/users/${USER_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`]
    ]);
    expect(anchors[1].previousSibling?.textContent).toContain('Platform-Engineering');
  });

  it('leaves the workspace name plain when it only appears inside a longer token', () => {
    const description = 'ada@example.com added view SuperPlatform to workspace West';
    const { container } = renderCard({
      linkBuilders,
      activities: [{ ...activity, description, metadata: {} }]
    });
    const list = activityList(container);

    expect([...list.querySelectorAll('a')].map((anchor) => anchor.textContent)).toEqual([
      'ada@example.com'
    ]);
    expect(list.textContent).toContain('SuperPlatform');
    expect(list.textContent).toContain('West');
  });

  it('leaves the workspace name plain when the event has no workspace id', () => {
    const { container } = renderCard({
      linkBuilders,
      activities: [{ ...activity, actedUpon: undefined }]
    });
    const list = activityList(container);

    expect([...list.querySelectorAll('a')].map((anchor) => anchor.textContent)).toEqual([
      'ada@example.com',
      'Checkout'
    ]);
    expect(list.textContent).toContain('Platform');
  });

  it('links a design identified by the legacy metadata.design_name key', () => {
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          metadata: { designId: DESIGN_ID, design_name: 'Checkout' }
        }
      ]
    });
    const designLink = [...activityList(container).querySelectorAll('a')].find(
      (anchor) => anchor.textContent === 'Checkout'
    );

    expect(designLink?.getAttribute('href')).toBe(`/designs/${DESIGN_ID}`);
  });

  it('links a design identified by the legacy metadata.design_id key', () => {
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          metadata: { design_id: DESIGN_ID, design_name: 'Checkout' }
        }
      ]
    });
    const designLink = [...activityList(container).querySelectorAll('a')].find(
      (anchor) => anchor.textContent === 'Checkout'
    );

    expect(designLink?.getAttribute('href')).toBe(`/designs/${DESIGN_ID}`);
  });

  it('prefers designId when a legacy design_id is also present', () => {
    const legacyId = '66666666-6666-4666-8666-666666666666';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          metadata: { designId: DESIGN_ID, design_id: legacyId, designName: 'Checkout' }
        }
      ]
    });
    const designLink = [...activityList(container).querySelectorAll('a')].find(
      (anchor) => anchor.textContent === 'Checkout'
    );

    expect(designLink?.getAttribute('href')).toBe(`/designs/${DESIGN_ID}`);
  });

  it('links a design whose name repeats an earlier template word', () => {
    const description = 'ada@example.com added design design to workspace Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          description,
          metadata: { designId: DESIGN_ID, designName: 'design' }
        }
      ]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(activityList(container).textContent).toBe(rowText(description));
    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/users/${USER_ID}`],
      ['design', `/designs/${DESIGN_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`]
    ]);
    expect(anchors[1].previousSibling?.textContent).toBe(' added design ');
  });

  it('links a design named added at the resource slot', () => {
    const description = 'ada@example.com added design added to workspace Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          description,
          metadata: { designId: DESIGN_ID, designName: 'added' }
        }
      ]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/users/${USER_ID}`],
      ['added', `/designs/${DESIGN_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`]
    ]);
    expect(anchors[1].previousSibling?.textContent).toBe(' added design ');
  });

  it('binds a design named added to its slot when the user text is absent from the description', () => {
    const description = 'grace@example.com added design added to workspace Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          owner: undefined,
          description,
          metadata: { designId: DESIGN_ID, designName: 'added' }
        }
      ]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['added', `/designs/${DESIGN_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`]
    ]);
    expect(anchors[0].previousSibling?.textContent).toBe('grace@example.com added design ');
  });

  it('binds a design named added to its slot when the workspace is not in the list', () => {
    const description = 'ada@example.com added design added to workspace Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          actedUpon: '44444444-4444-4444-8444-444444444444',
          description,
          metadata: { designId: DESIGN_ID, designName: 'added' }
        }
      ]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/users/${USER_ID}`],
      ['added', `/designs/${DESIGN_ID}`]
    ]);
    expect(anchors[1].previousSibling?.textContent).toBe(' added design ');
  });

  it('links a removed design whose name repeats the template word', () => {
    const description = 'ada@example.com removed design design from workspace Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          description,
          metadata: { designId: DESIGN_ID, designName: 'design' }
        }
      ]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/users/${USER_ID}`],
      ['design', `/designs/${DESIGN_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`]
    ]);
    expect(anchors[1].previousSibling?.textContent).toBe(' removed design ');
  });

  it('keeps the leading email on the user when the design name is that email', () => {
    const description = 'ada@example.com added design ada@example.com to workspace Platform';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          description,
          metadata: { designId: DESIGN_ID, designName: 'ada@example.com' }
        }
      ]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/users/${USER_ID}`],
      ['ada@example.com', `/designs/${DESIGN_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`]
    ]);
    expect(anchors[1].previousSibling?.textContent).toBe(' added design ');
  });

  it('links the parenthetical actor when a failed design add repeats the actor email', () => {
    const description =
      'failed to add design ada@example.com to workspace Platform (ada@example.com)';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          description,
          metadata: { designId: DESIGN_ID, designName: 'ada@example.com' }
        }
      ]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(activityList(container).textContent).toBe(rowText(description));
    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/designs/${DESIGN_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`],
      ['ada@example.com', `/users/${USER_ID}`]
    ]);
    expect(anchors[0].previousSibling?.textContent).toBe('failed to add design ');
    expect(anchors[2].previousSibling?.textContent).toBe(' (');
  });

  it('links the parenthetical actor when a failed design remove repeats the actor email', () => {
    const description =
      'failed to remove design ada@example.com from workspace Platform (ada@example.com)';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          description,
          metadata: { designId: DESIGN_ID, designName: 'ada@example.com' }
        }
      ]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['ada@example.com', `/designs/${DESIGN_ID}`],
      ['Platform', `/workspaces/${WORKSPACE_ID}`],
      ['ada@example.com', `/users/${USER_ID}`]
    ]);
    expect(anchors[2].previousSibling?.textContent).toBe(' (');
  });

  it('links the parenthetical actor when the design name repeats the email and has no id', () => {
    const description =
      'failed to add design ada@example.com to workspace Platform (ada@example.com)';
    const { container } = renderCard({
      linkBuilders,
      activities: [
        {
          ...activity,
          description,
          metadata: { designName: 'ada@example.com' }
        }
      ]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      ['Platform', `/workspaces/${WORKSPACE_ID}`],
      ['ada@example.com', `/users/${USER_ID}`]
    ]);
    expect(anchors[1].previousSibling?.textContent).toBe(' (');
  });

  it('links the workspace name rather than the parenthetical actor when they are the same email', () => {
    const email = 'ada@example.com';
    const description = `unable to create workspace: ${email} (${email})`;
    const { container } = renderCard({
      linkBuilders,
      workspaces: [{ id: WORKSPACE_ID, name: email }],
      activities: [{ ...activity, description, metadata: {} }]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(activityList(container).textContent).toBe(rowText(description));
    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      [email, `/workspaces/${WORKSPACE_ID}`],
      [email, `/users/${USER_ID}`]
    ]);
    expect(anchors[0].previousSibling?.textContent).toBe('unable to create workspace: ');
    expect(anchors[1].previousSibling?.textContent).toBe(' (');
  });

  it('links an updated workspace the same way when the name repeats the actor email', () => {
    const email = 'ada@example.com';
    const description = `unable to update workspace: ${email} (${email})`;
    const { container } = renderCard({
      linkBuilders,
      workspaces: [{ id: WORKSPACE_ID, name: email }],
      activities: [{ ...activity, description, metadata: {} }]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      [email, `/workspaces/${WORKSPACE_ID}`],
      [email, `/users/${USER_ID}`]
    ]);
    expect(anchors[0].previousSibling?.textContent).toBe('unable to update workspace: ');
  });

  it('links the workspace before the parenthetical actor on a failed team assignment', () => {
    const email = 'ada@example.com';
    const description = `failed to add team Platform to workspace ${email} (${email})`;
    const { container } = renderCard({
      linkBuilders,
      workspaces: [{ id: WORKSPACE_ID, name: email }],
      activities: [{ ...activity, description, metadata: {} }]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      [email, `/workspaces/${WORKSPACE_ID}`],
      [email, `/users/${USER_ID}`]
    ]);
    expect(anchors[0].previousSibling?.textContent).toBe(
      'failed to add team Platform to workspace '
    );
    expect(anchors[1].previousSibling?.textContent).toBe(' (');
  });

  it('keeps the leading email on the user when a created workspace repeats it', () => {
    const email = 'ada@example.com';
    const description = `${email} created workspace ${email}`;
    const { container } = renderCard({
      linkBuilders,
      workspaces: [{ id: WORKSPACE_ID, name: email }],
      activities: [{ ...activity, description, metadata: {} }]
    });
    const anchors = [...activityList(container).querySelectorAll('a')];

    expect(anchors.map((anchor) => [anchor.textContent, anchor.getAttribute('href')])).toEqual([
      [email, `/users/${USER_ID}`],
      [email, `/workspaces/${WORKSPACE_ID}`]
    ]);
    expect(anchors[1].previousSibling?.textContent).toBe(' created workspace ');
  });

  it('shows the empty state when events loaded and the feed is empty', () => {
    renderCard({ activities: [] });

    expect(screen.getByText('No activities found for this workspace.')).toBeTruthy();
  });
});
