import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { CopyToClipboard } from '../custom/ResourceDetailFormatters/Component';
import { SistentThemeProvider } from '../theme';

// Component.tsx imports Formatter.tsx, which pulls in ResponsiveDataTable and
// through it @sistent/mui-datatables -> react-dnd (ESM-only), and CustomTooltip
// -> react-markdown. These tests render neither a table nor markdown.
jest.mock('@sistent/mui-datatables', () => ({ __esModule: true, default: () => null }));
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <>{children}</>
}));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => undefined }));
jest.mock('rehype-raw', () => ({ __esModule: true, default: () => undefined }));

const value = 'kubectl get pods --all-namespaces';

const setClipboard = (clipboard: { writeText: jest.Mock } | undefined) => {
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
};

const renderCopy = () =>
  render(
    <SistentThemeProvider>
      <CopyToClipboard data={value} />
    </SistentThemeProvider>
  );

describe('CopyToClipboard', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('has an accessible name and copies the value', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    renderCopy();

    fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(value));
  });

  it('does not throw when the page has no clipboard access', async () => {
    // jsdom reports an exception thrown by an event handler as a window error
    // event instead of rethrowing it from dispatchEvent.
    const onError = jest.fn((event: ErrorEvent) => event.preventDefault());
    window.addEventListener('error', onError);
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    setClipboard(undefined);
    renderCopy();

    try {
      fireEvent.click(screen.getByRole('button'));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(onError).not.toHaveBeenCalled();
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('error', onError);
      process.off('unhandledRejection', unhandled);
    }
  });

  it('handles a rejected clipboard write', async () => {
    const denied = new DOMException('Write permission denied.', 'NotAllowedError');
    const writeText = jest.fn().mockRejectedValue(denied);
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    setClipboard({ writeText });
    renderCopy();

    try {
      fireEvent.click(screen.getByRole('button'));
      await waitFor(() => expect(writeText).toHaveBeenCalled());
      // Let a rejection that nothing handles reach the process handler.
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});
