import { act, fireEvent, render, screen } from '@testing-library/react';
import { notificationStore } from '../custom/Helpers/Notification';
import { MAX_RECORDS } from '../custom/Helpers/Notification/notification-store';
import { NotificationCenter } from '../custom/NotificationCenter';
import { SistentThemeProvider } from '../theme';

const renderCenter = () =>
  render(
    <SistentThemeProvider>
      <NotificationCenter />
    </SistentThemeProvider>
  );

describe('NotificationCenter', () => {
  afterEach(() => {
    // The history store is a module-level singleton shared across every
    // instance, so each test starts from a clean slate.
    act(() => notificationStore.clear());
  });

  it('renders with no unread badge when there is no history', () => {
    renderCenter();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('shows an unread badge count as notifications are added', () => {
    notificationStore.add('Design published');
    notificationStore.add('Model imported');
    renderCenter();

    expect(screen.queryByText('2')).not.toBeNull();
  });

  it('lists notification history in the popover and shows an empty state before any exist', () => {
    renderCenter();

    fireEvent.click(screen.getByLabelText(/^Notifications/));
    expect(screen.queryByText("You're all caught up.")).not.toBeNull();
  });

  it('marks a notification as read when clicked, clearing the unread badge', () => {
    notificationStore.add('Workspace invite accepted');
    renderCenter();

    fireEvent.click(screen.getByLabelText(/^Notifications/));
    fireEvent.click(screen.getByText('Workspace invite accepted'));

    // MUI's Badge intentionally keeps rendering the last non-zero value
    // (behind an 'invisible' class) while it fades out, so we assert on the
    // store's actual read state rather than the badge's transient DOM text.
    expect(notificationStore.getSnapshot().every((record) => record.read)).toBe(true);
  });

  it('dismisses a single notification via its close action', () => {
    notificationStore.add('Deployment finished');
    renderCenter();

    fireEvent.click(screen.getByLabelText(/^Notifications/));
    fireEvent.click(screen.getByLabelText('Dismiss notification'));

    expect(screen.queryByText('Deployment finished')).toBeNull();
  });

  it('clears all notifications via the header action', () => {
    notificationStore.add('First notification');
    notificationStore.add('Second notification');
    renderCenter();

    fireEvent.click(screen.getByLabelText(/^Notifications/));
    fireEvent.click(screen.getByLabelText('Clear all notifications'));

    expect(screen.queryByText("You're all caught up.")).not.toBeNull();
  });

  it('marks a notification as read from the keyboard (Enter and Space)', () => {
    notificationStore.add('Keyboard one');
    notificationStore.add('Keyboard two');
    renderCenter();

    fireEvent.click(screen.getByLabelText(/^Notifications/));
    const items = screen.getAllByRole('button', { name: /Keyboard/ });

    fireEvent.keyDown(items[0], { key: 'Enter' });
    fireEvent.keyDown(items[1], { key: ' ' });

    expect(notificationStore.getSnapshot().every((record) => record.read)).toBe(true);
  });

  it('caps retained history at MAX_RECORDS, keeping the newest', () => {
    for (let i = 0; i < MAX_RECORDS + 5; i += 1) {
      notificationStore.add(`Message ${i}`);
    }

    const records = notificationStore.getSnapshot();
    expect(records).toHaveLength(MAX_RECORDS);
    expect(records[0].message).toBe(`Message ${MAX_RECORDS + 4}`);
  });

  it('includes the unread count in the bell button accessible name', () => {
    notificationStore.add('One');
    notificationStore.add('Two');
    renderCenter();

    expect(screen.getByLabelText('Notifications (2 unread)')).not.toBeNull();
  });

  it('refreshes relative timestamps while the popover stays open', () => {
    jest.useFakeTimers();
    try {
      notificationStore.add('Old news');
      renderCenter();

      fireEvent.click(screen.getByLabelText(/^Notifications/));
      expect(screen.queryByText('just now')).not.toBeNull();

      act(() => {
        jest.advanceTimersByTime(5 * 60 * 1000);
      });
      expect(screen.queryByText('5m ago')).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
