import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import VisibilityChipMenu, {
  VIEW_VISIBILITY
} from '../custom/VisibilityChipMenu/VisibilityChipMenu';
import { SistentThemeProvider } from '../theme';

const PublicIcon = () => <svg data-testid="public-icon" />;
const PrivateIcon = () => <svg data-testid="private-icon" />;

const options: [string, React.ElementType][] = [
  [VIEW_VISIBILITY.PUBLIC, PublicIcon],
  [VIEW_VISIBILITY.PRIVATE, PrivateIcon]
];

const renderChip = (props: Partial<React.ComponentProps<typeof VisibilityChipMenu>> = {}) =>
  render(
    <SistentThemeProvider initialMode="light">
      <VisibilityChipMenu
        value={VIEW_VISIBILITY.PRIVATE}
        options={options}
        enabled
        {...props}
      />
    </SistentThemeProvider>
  );

describe('VisibilityChipMenu', () => {
  it('shows the current visibility icon and collapsed menu state on the chip', () => {
    renderChip();

    const trigger = screen.getByTestId('design-visibility-private');
    expect(screen.getByTestId('private-icon')).not.toBeNull();
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.getAttribute('aria-label')).toBe('Visibility: private, change visibility');
  });

  it('marks only the current option as selected when the menu opens', () => {
    renderChip();

    fireEvent.click(screen.getByTestId('design-visibility-private'));

    expect(
      screen.getByTestId('design-visibility-private').getAttribute('aria-expanded')
    ).toBe('true');
    const current = screen.getByTestId('visibility-toggle-private');
    expect(current.getAttribute('aria-selected')).toBe('true');
    expect(current.classList.contains('Mui-selected')).toBe(true);
    expect(
      screen.getByTestId('visibility-toggle-public').getAttribute('aria-selected')
    ).toBe('false');
  });

  it('calls onChange with the chosen visibility', () => {
    const onChange = jest.fn();
    renderChip({ onChange });

    fireEvent.click(screen.getByTestId('design-visibility-private'));
    fireEvent.click(screen.getByTestId('visibility-toggle-public'));

    expect(onChange).toHaveBeenCalledWith(VIEW_VISIBILITY.PUBLIC);
  });

  it('does not open when disabled', () => {
    renderChip({ enabled: false });

    const trigger = screen.getByTestId('design-visibility-private');
    expect((trigger as HTMLButtonElement).disabled).toBe(true);
    expect(trigger.getAttribute('aria-label')).toBe('Visibility: private');
    fireEvent.click(trigger);
    expect(screen.queryByTestId('visibility-toggle-public')).toBeNull();
  });
});
