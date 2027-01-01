import { act, render, screen } from '@testing-library/react';
import React from 'react';
import WorkspaceRecentActivityModal from '../custom/Workspaces/WorkspaceRecentActivityModal';
import { SistentThemeProvider } from '../theme';

// WorkspaceRecentActivityModal -> CustomTooltip -> Markdown -> react-markdown (ESM-only)
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => {} }));
jest.mock('rehype-raw', () => ({ __esModule: true, default: () => {} }));

type ModalProps = React.ComponentProps<typeof WorkspaceRecentActivityModal>;
type QueryResult = ReturnType<ModalProps['useGetEventsOfWorkspaceQuery']>;

const TOTAL_EVENTS = 36;
const PAGE_SIZE = 25;

const eventName = (index: number) => `event ${String(index + 1).padStart(2, '0')}`;

const eventsPage = (page: number): NonNullable<QueryResult['data']> => {
  const start = page * PAGE_SIZE;
  const count = Math.min(PAGE_SIZE, TOTAL_EVENTS - start);
  return {
    page,
    totalCount: TOTAL_EVENTS,
    data: Array.from({ length: count }, (_, offset) => ({
      createdAt: '2026-03-04T15:04:00.000Z',
      description: eventName(start + offset),
      firstName: 'Ada',
      lastName: 'Lovelace',
      avatarUrl: ''
    }))
  };
};

const firstPage = eventsPage(0);
const secondPage = eventsPage(1);

const renderedEvents = () => screen.queryAllByText(/^event \d+$/).map((node) => node.textContent);
const eventNames = (count: number) => Array.from({ length: count }, (_, index) => eventName(index));

describe('WorkspaceRecentActivityModal', () => {
  const originalIntersectionObserver = window.IntersectionObserver;
  let scrollToEnd: () => void;

  beforeEach(() => {
    window.IntersectionObserver = class {
      constructor(callback: ConstructorParameters<typeof IntersectionObserver>[0]) {
        scrollToEnd = () =>
          callback(
            [{ isIntersecting: true } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver
          );
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    window.IntersectionObserver = originalIntersectionObserver;
  });

  it.each([
    ['sends page 0', firstPage],
    ['omits page 0', { ...firstPage, page: undefined }]
  ])('shows each event once when the server %s', (_, initialPage) => {
    let loadedPages = 0;

    // Like RTK Query, keep returning the previous page as `data` while the next one is pending.
    const useGetEventsOfWorkspaceQuery: ModalProps['useGetEventsOfWorkspaceQuery'] = ({ page }) => {
      const pages = [initialPage, secondPage];
      const isFetching = page >= loadedPages;
      return {
        data: pages[isFetching ? loadedPages - 1 : page],
        isLoading: loadedPages === 0,
        isFetching
      };
    };

    const modal = () => (
      <SistentThemeProvider>
        <WorkspaceRecentActivityModal
          workspaceId="33333333-3333-4333-8333-333333333333"
          workspaceName="Platform"
          open
          handleClose={() => undefined}
          useGetEventsOfWorkspaceQuery={useGetEventsOfWorkspaceQuery}
        />
      </SistentThemeProvider>
    );

    const { rerender } = render(modal());

    loadedPages = 1;
    rerender(modal());
    expect(renderedEvents()).toEqual(eventNames(PAGE_SIZE));

    act(() => scrollToEnd());
    expect(renderedEvents()).toEqual(eventNames(PAGE_SIZE));

    loadedPages = 2;
    rerender(modal());
    expect(renderedEvents()).toEqual(eventNames(TOTAL_EVENTS));
  });
});
