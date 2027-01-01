import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { FeedbackButton, type FeedbackComponentProps } from '../custom/Feedback';
import { SistentThemeProvider } from '../theme';

// FeedbackButton transitively imports CustomTooltip -> Markdown ->
// react-markdown (ESM-only), which Jest does not transform. This suite never
// exercises markdown rendering. Mirrors DangerConfirmationModal.test.tsx.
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

const renderFeedback = (props: Partial<FeedbackComponentProps> = {}) => {
  const onSubmit = jest.fn();
  render(
    <SistentThemeProvider>
      <FeedbackButton onSubmit={onSubmit} renderPosition="right-middle" {...props} />
    </SistentThemeProvider>
  );
  return { onSubmit };
};

const trigger = () => screen.getByRole('button', { name: 'Feedback' });
const message = () => screen.getByRole('textbox') as HTMLTextAreaElement;
// The form stays mounted while closed; it is moved off screen instead.
const formOffset = () => getComputedStyle(trigger().nextElementSibling as Element).right;
const type = (value: string) => fireEvent.change(message(), { target: { value } });

describe('FeedbackButton message', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows defaultMessage when the form is opened from the trigger', () => {
    renderFeedback({ defaultMessage: 'Error details' });

    fireEvent.click(trigger());

    expect(message().value).toBe('Error details');
  });

  it('shows defaultMessage again after a form that started open is closed and reopened', () => {
    renderFeedback({ defaultMessage: 'Error details', defaultOpen: true });
    expect(message().value).toBe('Error details');

    fireEvent.click(trigger());
    fireEvent.click(trigger());

    expect(message().value).toBe('Error details');
  });

  it('opens empty when there is no defaultMessage', () => {
    renderFeedback();

    fireEvent.click(trigger());

    expect(message().value).toBe('');
  });

  it('keeps a new message when the form is reopened right after sending', () => {
    const { onSubmit } = renderFeedback({ defaultOpen: true });

    type('First message');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledWith({ label: 'Issue', message: 'First message' });

    // Close the confirmation and open the form again before it times out.
    fireEvent.click(trigger());
    fireEvent.click(trigger());
    type('Second message');
    act(() => {
      jest.advanceTimersByTime(2000);
    });

    expect(message().value).toBe('Second message');
  });

  it('closes the confirmation and clears the sent message after two seconds', () => {
    renderFeedback({ defaultOpen: true });

    type('First message');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByText('Submitting your feedback...')).toBeTruthy();
    expect(formOffset()).toBe('0px');

    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(screen.queryByText('Submitting your feedback...')).toBeNull();
    expect(formOffset()).toBe('-448px');

    // Picking a category shows the message box without the trigger, which would
    // reset the message itself.
    fireEvent.click(screen.getByRole('button', { name: 'Issue' }));
    expect(message().value).toBe('');
  });
});
