import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import ShareModal from '../custom/ShareModal/ShareModal';
import { SistentThemeProvider } from '../theme';

// ESM-only sources that jest does not transform; not needed by these tests.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <>{children}</>
}));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => undefined }));
jest.mock('rehype-raw', () => ({ __esModule: true, default: () => undefined }));

const owner = { id: 'owner-id', firstName: 'Olive', lastName: 'Owner', email: 'olive@example.com' };
const shareableLink = 'https://cloud.layer5.io/design/my-design';

type ShareModalProps = React.ComponentProps<typeof ShareModal>;

const clickCopyLink = (clipboard: { writeText: jest.Mock } | undefined) => {
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
  const notify = jest.fn();
  const props = {
    handleShareModalClose: jest.fn(),
    selectedResource: { id: 'design-id', name: 'My Design', visibility: 'private' },
    dataName: 'design',
    ownerData: owner,
    currentUser: owner,
    fetchAccessActors: jest.fn().mockResolvedValue([owner]),
    handleUpdateVisibility: jest.fn().mockResolvedValue({ error: '' }),
    resourceAccessMutator: jest.fn().mockResolvedValue({}),
    notify,
    useGetAllUsersQuery: () => ({ data: { data: [] }, isLoading: false }),
    shareableLink,
    mesheryURL: 'https://cloud.layer5.io'
  } as unknown as ShareModalProps;

  render(
    <SistentThemeProvider>
      <ShareModal {...props} />
    </SistentThemeProvider>
  );
  fireEvent.click(screen.getByRole('button', { name: /copy link/i }));

  return notify;
};

const copied = { message: 'Link copied to clipboard', event_type: 'success' };
const notCopied = { message: 'Unable to copy link to clipboard', event_type: 'error' };

// The first render in a worker can exceed the 5s default under a parallel run.
jest.setTimeout(20_000);

describe('ShareModal copy link', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('reports success only once the link is in the clipboard', async () => {
    let finishWrite: () => void = () => undefined;
    const writeText = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finishWrite = resolve;
        })
    );

    const notify = clickCopyLink({ writeText });

    expect(writeText).toHaveBeenCalledWith(shareableLink);
    expect(notify).not.toHaveBeenCalled();
    finishWrite();
    await waitFor(() => expect(notify).toHaveBeenCalledWith(copied));
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('reports an error when the browser blocks the copy', async () => {
    const denied = new DOMException('Write permission denied.', 'NotAllowedError');

    const notify = clickCopyLink({ writeText: jest.fn().mockRejectedValue(denied) });

    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect(notify.mock.calls).toEqual([[notCopied]]);
  });

  it('reports an error when the page has no clipboard access', async () => {
    const notify = clickCopyLink(undefined);

    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect(notify.mock.calls).toEqual([[notCopied]]);
  });
});
