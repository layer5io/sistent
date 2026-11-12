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
});

describe('WorkspaceActivityCard links', () => {
  const description = 'ada@example.com published Checkout in Platform';

  const activity = {
    id: '44444444-4444-4444-8444-444444444444',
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

    for (const id of [USER_ID, DESIGN_ID, WORKSPACE_ID, activity.id]) {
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

  it('uses the selected workspace name when actedUpon is not in the list', () => {
    const otherId = '55555555-5555-4555-8555-555555555555';
    const { container } = renderCard({
      linkBuilders,
      activities: [{ ...activity, actedUpon: otherId }]
    });
    const list = activityList(container);
    const workspaceLink = [...list.querySelectorAll('a')].find(
      (anchor) => anchor.textContent === 'Platform'
    );

    expect(workspaceLink?.getAttribute('href')).toBe(`/workspaces/${otherId}`);
    expect(list.textContent).not.toContain(otherId);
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

  it('shows an error when events failed and the feed is empty', () => {
    renderCard({ activities: [], isEventsError: true });

    expect(screen.getByText('Unable to load workspace activity.')).toBeTruthy();
    expect(screen.queryByText('No activities found for this workspace.')).toBeNull();
  });

  it('shows the empty state when events loaded and the feed is empty', () => {
    renderCard({ activities: [], isEventsError: false });

    expect(screen.getByText('No activities found for this workspace.')).toBeTruthy();
    expect(screen.queryByText('Unable to load workspace activity.')).toBeNull();
  });

  it('keeps the loader in front of the error state while events are loading', () => {
    const { container } = renderCard({
      activities: [],
      isEventsError: true,
      isEventsLoading: true
    });

    expect(container.querySelector('[role="progressbar"]')).not.toBeNull();
    expect(screen.queryByText('Unable to load workspace activity.')).toBeNull();
    expect(screen.queryByText('No activities found for this workspace.')).toBeNull();
  });
});
