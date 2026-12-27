import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { FormatId } from '../custom/FormatId';
import { SistentThemeProvider } from '../theme';

describe('FormatId', () => {
  const sampleId = '12345678-1234-5678-1234-567812345678';
  let writeTextMock: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    writeTextMock = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const renderFormatId = (onParentClick?: () => void) =>
    render(
      <SistentThemeProvider>
        <div onClick={onParentClick}>
          <FormatId id={sampleId} />
        </div>
      </SistentThemeProvider>
    );

  it('renders a truncated id with an accessible copy button', () => {
    renderFormatId();

    expect(screen.getByText('12345678-123...')).toBeTruthy();
    const copyButton = screen.getByRole('button', { name: 'Copy ID' });
    expect(copyButton.getAttribute('type')).toBe('button');
  });

  it('copies the full id, stops click propagation, and resets copied state after 2s', async () => {
    const parentClick = jest.fn();
    renderFormatId(parentClick);

    const copyButton = screen.getByRole('button', { name: 'Copy ID' });
    await act(async () => {
      fireEvent.click(copyButton);
    });

    expect(writeTextMock).toHaveBeenCalledWith(sampleId);
    expect(parentClick).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Copied ID' })).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(2000);
    });

    expect(screen.getByRole('button', { name: 'Copy ID' })).toBeTruthy();
  });

  it('resets the timeout on rapid clicks and cleans up on unmount', async () => {
    const { unmount } = renderFormatId();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy ID' }));
    });

    act(() => {
      jest.advanceTimersByTime(1500);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copied ID' }));
    });

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByRole('button', { name: 'Copied ID' })).toBeTruthy();

    unmount();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('does not mark as copied when clipboard write rejects', async () => {
    writeTextMock.mockRejectedValueOnce(new Error('Permission denied'));
    renderFormatId();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy ID' }));
    });

    expect(screen.getByRole('button', { name: 'Copy ID' })).toBeTruthy();
  });

  it('handles unavailable navigator.clipboard safely without marking copied', () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true
    });
    const parentClick = jest.fn();
    renderFormatId(parentClick);

    fireEvent.click(screen.getByRole('button', { name: 'Copy ID' }));

    expect(parentClick).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Copy ID' })).toBeTruthy();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('ignores deferred clipboard resolution after unmount', async () => {
    let resolveWrite: (() => void) | undefined;
    writeTextMock.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveWrite = resolve;
      })
    );

    const { unmount } = renderFormatId();
    fireEvent.click(screen.getByRole('button', { name: 'Copy ID' }));
    unmount();

    const setTimeoutSpy = jest.spyOn(global, 'setTimeout');
    await act(async () => {
      resolveWrite?.();
    });

    expect(setTimeoutSpy).not.toHaveBeenCalled();
  });
});
