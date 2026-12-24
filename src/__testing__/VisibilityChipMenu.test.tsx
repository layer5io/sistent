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

    const trigger = screen.getByRole('button', {
      name: 'Visibility: private, change visibility'
    });
    expect(screen.getByTestId('private-icon')).not.toBeNull();
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('marks only the current option as checked, with a check, when the menu opens', () => {
    renderChip();

    fireEvent.click(
      screen.getByRole('button', { name: 'Visibility: private, change visibility' })
    );

    expect(
      screen
        .getByRole('button', { name: 'Visibility: private, change visibility' })
        .getAttribute('aria-expanded')
    ).toBe('true');
    const current = screen.getByRole('menuitemradio', { name: /private/i, checked: true });
    expect(current.classList.contains('Mui-selected')).toBe(true);
    expect(screen.getAllByTestId('visibility-selected-check')).toHaveLength(1);
    expect(
      current.contains(screen.getByTestId('visibility-selected-check'))
    ).toBe(true);
    expect(
      screen.getByRole('menuitemradio', { name: /public/i, checked: false })
    ).not.toBeNull();
  });

  it('calls onChange with the chosen visibility', () => {
    const onChange = jest.fn();
    renderChip({ onChange });

    fireEvent.click(
      screen.getByRole('button', { name: 'Visibility: private, change visibility' })
    );
    fireEvent.click(screen.getByRole('menuitemradio', { name: /public/i }));

    expect(onChange).toHaveBeenCalledWith(VIEW_VISIBILITY.PUBLIC);
  });

  it('does not open when disabled', () => {
    renderChip({ enabled: false });

    const trigger = screen.getByRole('button', { name: 'Visibility: private' });
    expect((trigger as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(trigger);
    expect(screen.queryByRole('menuitemradio')).toBeNull();
  });

  it('renders the label with no icon when no options are passed', () => {
    renderChip({ options: undefined });

    const trigger = screen.getByRole('button', {
      name: 'Visibility: private, change visibility'
    });
    expect(trigger.textContent).toContain(VIEW_VISIBILITY.PRIVATE);
    expect(screen.queryByTestId('private-icon')).toBeNull();
    expect(screen.queryByTestId('public-icon')).toBeNull();
  });

  it('renders the label with no icon when the value matches no option', () => {
    renderChip({ options: [[VIEW_VISIBILITY.PUBLIC, PublicIcon]] });

    const trigger = screen.getByRole('button', {
      name: 'Visibility: private, change visibility'
    });
    expect(trigger.textContent).toContain(VIEW_VISIBILITY.PRIVATE);
    expect(screen.queryByTestId('private-icon')).toBeNull();
    expect(screen.queryByTestId('public-icon')).toBeNull();
  });
});
