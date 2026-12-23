import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { createRef } from 'react';
import { PROMPT_VARIANTS, PromptComponent, type PromptRef } from '../custom/Prompt';
import { SistentThemeProvider } from '../theme';

// The Modal primitives transitively import CustomTooltip -> Markdown ->
// react-markdown (ESM-only), so those leaf modules are stubbed here.
// Mirrors DangerConfirmationModal.test.tsx.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}));

jest.mock('remark-gfm', () => ({
  __esModule: true,
  default: () => {}
}));

jest.mock('rehype-raw', () => ({
  __esModule: true,
  default: () => {}
}));

const showParams = {
  title: 'Delete design?',
  subtitle: 'This action cannot be undone.',
  primaryOption: 'Delete',
  variant: PROMPT_VARIANTS.DANGER
};

const renderPrompt = () => {
  const ref = createRef<PromptRef>();
  const { unmount } = render(
    <SistentThemeProvider>
      <PromptComponent ref={ref} />
    </SistentThemeProvider>
  );
  const show = (params = showParams) => {
    let promise!: Promise<string>;
    act(() => {
      promise = ref.current!.show(params);
    });
    return promise;
  };
  return { show, unmount };
};

describe('PromptComponent', () => {
  it('resolves CANCEL when dismissed via the backdrop', async () => {
    const { show } = renderPrompt();
    const promise = show();

    const backdrop = document.querySelector('.MuiBackdrop-root');
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);

    await expect(promise).resolves.toBe('CANCEL');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('resolves CANCEL when dismissed via Escape', async () => {
    const { show } = renderPrompt();
    const promise = show();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' });

    await expect(promise).resolves.toBe('CANCEL');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('resolves CANCEL when dismissed via the close icon', async () => {
    const { show } = renderPrompt();
    const promise = show();

    fireEvent.click(screen.getByTestId('modal-close-btn'));

    await expect(promise).resolves.toBe('CANCEL');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('resolves CANCEL from the Cancel button and the primary option from the primary button', async () => {
    const { show } = renderPrompt();

    const cancelled = show();
    fireEvent.click(screen.getByTestId('prompt-secondary-button'));
    await expect(cancelled).resolves.toBe('CANCEL');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const confirmed = show();
    fireEvent.click(screen.getByTestId('prompt-primary-button'));
    await expect(confirmed).resolves.toBe('Delete');
  });

  it('settles the first promise with CANCEL when show() is called again while open', async () => {
    const { show } = renderPrompt();

    const first = show();
    const second = show({ ...showParams, title: 'Delete another design?' });

    await expect(first).resolves.toBe('CANCEL');

    fireEvent.click(screen.getByTestId('prompt-primary-button'));
    await expect(second).resolves.toBe('Delete');
  });

  it('resolves CANCEL when unmounted while open', async () => {
    const { show, unmount } = renderPrompt();
    const promise = show();

    unmount();

    await expect(promise).resolves.toBe('CANCEL');
  });
});
