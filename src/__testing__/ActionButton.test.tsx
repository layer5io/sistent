import { type PopperProps } from '@mui/material';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { Dialog } from '../base';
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
  const onValidate = jest.fn();
  const onDryRun = jest.fn();
  const options: Option[] = [
    { label: 'Validate', icon: null, onClick: onValidate },
    { label: 'Hidden', icon: null, onClick: jest.fn(), show: false },
    { label: 'Separator', icon: null, onClick: jest.fn(), isDivider: true },
    { label: 'Dry Run', icon: null, onClick: onDryRun }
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
        expect.objectContaining({ open: true, placement: 'bottom-end' })
      );
      expect(mockPopper.mock.calls[mockPopper.mock.calls.length - 1][0].anchorEl).toBe(group);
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
      expect.objectContaining({ placement: 'bottom-start' })
    );
    expect(mockPopper.mock.calls[mockPopper.mock.calls.length - 1][0].anchorEl).toBe(
      screen.getByRole('group')
    );
  });

  it.each([
    ['primary', 'populated'],
    ['arrow', 'populated'],
    ['primary', 'empty'],
    ['arrow', 'empty']
  ])('dismisses only the %s-triggered %s menu on Escape inside a dialog', (trigger, menuState) => {
    const onDialogClose = jest.fn();
    const menuOptions =
      menuState === 'empty' ? options.map((option) => ({ ...option, show: false })) : options;
    render(
      <Dialog open onClose={onDialogClose}>
        <ActionButton label="Actions" options={menuOptions} />
      </Dialog>
    );
    const opener = screen.getByRole('button', {
      name: trigger === 'primary' ? /^Actions$/ : /^Actions menu$/
    });
    opener.focus();
    fireEvent.click(opener, { detail: 0 });
    const menu = within(screen.getByRole('dialog')).getByRole('menu');
    const expectedFocus =
      menuState === 'empty' ? menu : within(menu).getByRole('menuitem', { name: 'Validate' });
    expect(document.activeElement).toBe(expectedFocus);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(onDialogClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).not.toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('preserves outside field focus when that field hides the focused menu option', async () => {
    function Host() {
      const [hidden, setHidden] = useState(false);
      return (
        <Dialog open>
          <input aria-label="Filter" onFocus={() => setHidden(true)} />
          <ActionButton
            label="Actions"
            options={options.map((option) => ({
              ...option,
              show: !hidden && option.show !== false
            }))}
          />
        </Dialog>
      );
    }
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: /^Actions menu$/ }));
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Validate' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const field = screen.getByRole('textbox', { name: 'Filter' });
    act(() => field.focus());
    expect(document.activeElement).toBe(field);
    fireEvent.click(field);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(document.activeElement).toBe(field);
  });

  it('keeps the focused action when an earlier option becomes hidden', () => {
    const callbacks = [jest.fn(), jest.fn(), jest.fn()];
    const changingOptions = ['First', 'Second', 'Third'].map((label, index) => ({
      label,
      icon: null,
      onClick: callbacks[index]
    }));
    const { rerender } = render(<ActionButton label="Actions" options={changingOptions} />);
    fireEvent.click(screen.getByRole('button', { name: /^Actions menu$/ }));
    const second = screen.getByRole('menuitem', { name: 'Second' });
    second.focus();
    rerender(
      <ActionButton
        label="Actions"
        options={changingOptions.map((option, index) => ({ ...option, show: index !== 0 }))}
      />
    );
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Second' }));
    fireEvent.click(document.activeElement!);
    expect(callbacks[1]).toHaveBeenCalledTimes(1);
    expect(callbacks[1]).toHaveBeenCalledWith(expect.anything(), 0);
    expect(callbacks[0]).not.toHaveBeenCalled();
    expect(callbacks[2]).not.toHaveBeenCalled();
  });

  it.each(['primary', 'arrow'])(
    'keeps focus in the menu when options become hidden after the %s trigger opens it',
    (trigger) => {
      const onDialogClose = jest.fn();
      const { rerender } = render(
        <Dialog open onClose={onDialogClose}>
          <ActionButton label="Actions" options={options} />
        </Dialog>
      );
      const opener = screen.getByRole('button', {
        name: trigger === 'primary' ? /^Actions$/ : /^Actions menu$/
      });
      fireEvent.click(opener);
      expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Validate' }));
      rerender(
        <Dialog open onClose={onDialogClose}>
          <ActionButton
            label="Actions"
            options={options.map((option) => ({ ...option, show: false }))}
          />
        </Dialog>
      );
      const menu = within(screen.getByRole('dialog')).getByRole('menu');
      expect(document.activeElement).toBe(menu);
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
      expect(screen.queryByRole('menu')).toBeNull();
      expect(onDialogClose).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(opener);
    }
  );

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

  it.each(['primary', 'arrow'])('closes another instance when its %s opens', async (trigger) => {
    render(
      <>
        <ActionButton label="First" options={options} />
        <ActionButton label="Second" options={options} />
      </>
    );
    const first = screen.getByRole('button', { name: /^First menu$/ });
    fireEvent.click(first);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fireEvent.click(
      screen.getByRole('button', { name: trigger === 'primary' ? /^Second$/ : /^Second menu$/ })
    );
    expect(screen.getAllByRole('menu')).toHaveLength(1);
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('menu').getAttribute('aria-labelledby')).toBe(
      screen.getByRole('button', {
        name: trigger === 'primary' ? /^Second$/ : /^Second menu$/
      }).id
    );
  });

  it.each(['Escape', 'Tab', 'selection'])(
    'restores focus to the arrow on %s if the primary opener becomes disabled',
    (dismissal) => {
      const { rerender } = render(<ActionButton label="Actions" options={options} />);
      fireEvent.click(screen.getByRole('button', { name: /^Actions$/ }));
      rerender(<ActionButton label="Actions" options={options} defaultActionDisabled />);
      if (dismissal === 'selection') {
        fireEvent.click(screen.getByRole('menuitem', { name: options[0].label }));
      } else {
        fireEvent.keyDown(document.activeElement!, { key: dismissal });
      }
      expect(screen.queryByRole('menu')).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Actions menu$/ }));
    }
  );

  it('anchors the dropdown to the entire group rather than the arrow button', () => {
    render(<ActionButton label="Actions" defaultActionClick={onPrimary} options={options} />);
    const group = screen.getByRole('group');
    fireEvent.click(within(group).getAllByRole('button')[1]);

    expect(screen.getByRole('menu')).not.toBeNull();
    expect(mockPopper).toHaveBeenLastCalledWith(
      expect.objectContaining({ open: true, placement: 'bottom-end' })
    );
    expect(mockPopper.mock.calls[mockPopper.mock.calls.length - 1][0].anchorEl).toBe(group);
  });

  it('keeps the primary action independent from the dropdown', () => {
    render(<ActionButton label="Actions" defaultActionClick={onPrimary} options={options} />);
    fireEvent.click(screen.getByRole('button', { name: /^Actions$/ }));
    expect(onPrimary).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('dismisses the open dropdown when invoking the primary action', () => {
    render(<ActionButton label="Actions" defaultActionClick={onPrimary} options={options} />);
    const arrow = screen.getByRole('button', { name: /^Actions menu$/ });
    fireEvent.click(arrow);
    expect(screen.getByRole('menu')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Actions$/ }));

    expect(onPrimary).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(arrow.getAttribute('aria-expanded')).toBe('false');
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
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      options[0].label,
      options[3].label
    ]);
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Validate' }));
    expect(screen.queryByText(options[1].label)).toBeNull();
    expect(screen.getByRole('separator')).not.toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: options[3].label }));
    expect(onDryRun).toHaveBeenCalledTimes(1);
    expect(onDryRun).toHaveBeenCalledWith(expect.anything(), 2);
    for (const option of options.slice(0, 3)) {
      expect(option.onClick).not.toHaveBeenCalled();
    }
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
    expect(mockPopper).toHaveBeenLastCalledWith(expect.objectContaining({ open: true }));
    expect(mockPopper.mock.calls[mockPopper.mock.calls.length - 1][0].anchorEl).toBe(group);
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
