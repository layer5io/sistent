import { type PopperProps } from '@mui/material';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ActionButton, type Option } from '../custom/ActionButton';

const mockPopper = jest.fn();

// Observe the anchoring boundary while retaining the real menu and Popper behavior.
jest.mock('../base/Popper', () => {
  const actual = jest.requireActual('../base/Popper');
  return {
    ...actual,
    Popper: (props: PopperProps) => {
      mockPopper(props);
      return <actual.Popper {...props} />;
    }
  };
});

describe('ActionButton dropdown', () => {
  const onPrimary = jest.fn();
  const onOption = jest.fn();
  const options: Option[] = [
    { label: 'Validate', icon: null, onClick: onOption },
    { label: 'Hidden', icon: null, onClick: jest.fn(), show: false },
    { label: 'Separator', icon: null, onClick: jest.fn(), isDivider: true },
    { label: 'Dry Run', icon: null, onClick: onOption }
  ];

  beforeEach(() => jest.clearAllMocks());

  it.each(['primary', 'arrow'])(
    'uses the group anchor when opened through the %s fallback trigger',
    (trigger) => {
      render(<ActionButton label="Action" options={options} />);
      const group = screen.getByRole('group');
      const opener = within(group).getByRole('button', {
        name: trigger === 'primary' ? /^Action$/ : /^Action menu$/
      });
      fireEvent.click(opener);
      expect(mockPopper).toHaveBeenLastCalledWith(
        expect.objectContaining({ open: true, anchorEl: group, placement: 'bottom-end' })
      );
      expect(opener.getAttribute('aria-expanded')).toBe('true');
      expect(opener.getAttribute('aria-controls')).toBe(screen.getByRole('menu').id);
      expect(screen.getByRole('menu').getAttribute('aria-labelledby')).toBe(opener.id);
      fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
      expect(screen.queryByRole('menu')).toBeNull();
      expect(document.activeElement).toBe(opener);
      expect(opener.getAttribute('aria-expanded')).toBe('false');
    }
  );

  it('supports a custom placement without changing the group anchor', () => {
    render(<ActionButton label="Actions" options={options} placement="bottom-start" />);
    fireEvent.click(screen.getByRole('button', { name: /^Actions menu$/ }));
    expect(mockPopper).toHaveBeenLastCalledWith(
      expect.objectContaining({ anchorEl: screen.getByRole('group'), placement: 'bottom-start' })
    );
  });

  it.each(['primary', 'arrow'])(
    'focuses an all-hidden menu and dismisses it from the %s fallback trigger',
    (trigger) => {
      render(
        <ActionButton
          label="Actions"
          options={options.map((option) => ({ ...option, show: false }))}
        />
      );
      const opener = screen.getByRole('button', {
        name: trigger === 'primary' ? /^Actions$/ : /^Actions menu$/
      });
      opener.focus();
      // jsdom does not synthesize native button clicks from keyboard events.
      // A keyboard-generated click has detail 0 and leaves the opener focused.
      fireEvent.click(opener, { detail: 0 });
      const menu = screen.getByRole('menu');
      expect(within(menu).queryAllByRole('menuitem')).toHaveLength(0);
      expect(document.activeElement).toBe(menu);
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
      expect(screen.queryByRole('menu')).toBeNull();
      expect(document.activeElement).toBe(opener);
      expect(opener.getAttribute('aria-expanded')).toBe('false');
    }
  );

  it('associates multiple instances with distinct menus', () => {
    render(
      <>
        <ActionButton label="First" options={options} />
        <ActionButton label="Second" options={options} />
      </>
    );
    fireEvent.click(screen.getByRole('button', { name: /^First menu$/ }));
    const firstId = screen.getByRole('menu').id;
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /^Second menu$/ }));
    expect(screen.getByRole('menu').id).not.toBe(firstId);
    expect(
      screen.getByRole('button', { name: /^Second menu$/ }).getAttribute('aria-controls')
    ).toBe(screen.getByRole('menu').id);
  });

  it('closes on Tab without preventing native focus navigation', () => {
    render(<ActionButton label="Actions" options={options} />);
    const arrow = screen.getByRole('button', { name: /^Actions menu$/ });
    fireEvent.click(arrow);
    expect(fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' })).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(arrow);
  });

  it('anchors the dropdown to the entire group rather than the arrow button', () => {
    render(<ActionButton label="Actions" defaultActionClick={onPrimary} options={options} />);
    const group = screen.getByRole('group');
    fireEvent.click(within(group).getAllByRole('button')[1]);

    expect(screen.getByRole('menu')).not.toBeNull();
    expect(mockPopper).toHaveBeenLastCalledWith(
      expect.objectContaining({ open: true, anchorEl: group, placement: 'bottom-end' })
    );
  });

  it('keeps the primary action independent from the dropdown', () => {
    render(<ActionButton label="Actions" defaultActionClick={onPrimary} options={options} />);
    fireEvent.click(screen.getByRole('button', { name: /^Actions$/ }));
    expect(onPrimary).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('preserves primary disabled state while allowing dropdown actions', () => {
    render(
      <ActionButton
        label="Actions"
        defaultActionClick={onPrimary}
        defaultActionDisabled
        options={options}
      />
    );
    const buttons = within(screen.getByRole('group')).getAllByRole('button');
    fireEvent.click(buttons[0]);
    expect(onPrimary).not.toHaveBeenCalled();
    expect(buttons[0].hasAttribute('disabled')).toBe(true);
    fireEvent.click(buttons[1]);
    expect(screen.getByRole('menu')).not.toBeNull();
  });

  it('renders visible options and closes after invoking an option', () => {
    render(<ActionButton label="Actions" defaultActionClick={onPrimary} options={options} />);
    fireEvent.click(within(screen.getByRole('group')).getAllByRole('button')[1]);
    for (const option of options) {
      if (option.show !== false && !option.isDivider) {
        expect(screen.getByRole('menuitem', { name: option.label })).not.toBeNull();
      }
    }
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Validate' }));
    expect(screen.queryByText(options[1].label)).toBeNull();
    expect(screen.getByRole('separator')).not.toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: options[3].label }));
    expect(onOption).toHaveBeenCalledWith(expect.anything(), 2);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('toggles closed and reopens against the same group', () => {
    render(<ActionButton label="Actions" defaultActionClick={onPrimary} options={options} />);
    const group = screen.getByRole('group');
    const arrow = within(group).getAllByRole('button')[1];
    fireEvent.click(arrow);
    fireEvent.click(arrow);
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(arrow);
    expect(mockPopper).toHaveBeenLastCalledWith(
      expect.objectContaining({ open: true, anchorEl: group })
    );
  });

  it('closes on a click outside the component', async () => {
    render(<ActionButton label="Actions" defaultActionClick={onPrimary} options={options} />);
    fireEvent.click(within(screen.getByRole('group')).getAllByRole('button')[1]);
    // ClickAwayListener deliberately ignores the opening event.
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.click(document.body);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });
});
