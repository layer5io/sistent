import * as React from 'react';
import {
  Button,
  ButtonGroup,
  ClickAwayListener,
  Divider,
  MenuItem,
  MenuList,
  Paper,
  Popper
} from '../../base';
import { DropDownIcon } from '../../icons';

const dialogPopperOptions = { strategy: 'fixed' as const };

/**
 * Represents an individual menu item in the ActionButton dropdown.
 */
export interface Option {
  /** Leading icon rendered next to the menu item label. */
  icon: React.ReactNode;
  /** Display text for the menu option. */
  label: string;
  /** Click callback triggered when the option is selected. */
  onClick: (event: React.MouseEvent<HTMLLIElement, MouseEvent>, index: number) => void;
  /** When true, renders a horizontal Divider instead of a MenuItem. */
  isDivider?: boolean;
  /** Set to false to hide the option. Keep its array position when toggling visibility. */
  show?: boolean;
}

/**
 * Props for the ActionButton split-button component.
 */
export interface ActionButtonProps {
  /**
   * Optional primary button callback. The button closes the dropdown before invoking it.
   * If omitted, the primary button toggles the dropdown.
   */
  defaultActionClick?: () => void;
  /** Whether the primary action button is disabled. */
  defaultActionDisabled?: boolean;
  /** List of dropdown menu options. */
  options: Option[];
  /** Primary button label text. */
  label: string;
  /** Popper placement relative to the button group; defaults to `'bottom-end'`. */
  placement?: 'bottom-start' | 'bottom' | 'bottom-end' | 'top-start' | 'top' | 'top-end';
}

/**
 * Split button with a dropdown and an optional primary action.
 * Opening the dropdown focuses the first item, or the menu itself when no item can receive focus.
 * Escape, Tab, and menu selection close it and return focus to the opener or, if disabled, the arrow.
 * Escape from the menu leaves an enclosing dialog open.
 * Tab continues native focus navigation.
 */
export default function ActionButton({
  defaultActionClick,
  defaultActionDisabled = false,
  options,
  label,
  placement = 'bottom-end'
}: ActionButtonProps): JSX.Element {
  const [open, setOpen] = React.useState(false);
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const openerRef = React.useRef<HTMLButtonElement>(null);
  const menuPaperRef = React.useRef<HTMLDivElement>(null);
  const focusedMenuElementRef = React.useRef<HTMLElement | null>(null);
  const menuId = React.useId();
  const primaryId = `${menuId}-primary`;
  const toggleId = `${menuId}-toggle`;

  React.useLayoutEffect(() => {
    if (open && focusedMenuElementRef.current && !focusedMenuElementRef.current.isConnected) {
      const menu = menuPaperRef.current?.querySelector<HTMLElement>('[role="menu"]');
      const firstItem = menu?.querySelector<HTMLElement>(
        '[role="menuitem"]:not([aria-disabled="true"])'
      );
      (firstItem ?? menu)?.focus();
    }
  });

  // Let trigger clicks reach click-away listeners on other ActionButton instances.
  const handleToggle = (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
    openerRef.current = event.currentTarget;
    setOpen((prevOpen) => !prevOpen);
  };

  const handleClose = (event: MouseEvent | TouchEvent) => {
    if (anchorRef.current && anchorRef.current.contains(event.target as Node)) {
      return;
    }
    setOpen(false);
  };

  const restoreFocus = () => {
    const opener = openerRef.current;
    const toggle = anchorRef.current?.ownerDocument.getElementById(toggleId);
    (opener && !opener.disabled ? opener : toggle)?.focus();
  };

  const handleMainClick = (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => {
    if (defaultActionClick) {
      setOpen(false);
      defaultActionClick();
    } else {
      handleToggle(event);
    }
  };

  const dialog = anchorRef.current?.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]');

  return (
    <React.Fragment>
      <ButtonGroup
        variant="contained"
        style={{ boxShadow: 'none' }}
        ref={anchorRef}
        aria-label="Button group with a nested menu"
      >
        <Button
          onClick={handleMainClick}
          variant="contained"
          disabled={defaultActionDisabled}
          id={primaryId}
          aria-haspopup={!defaultActionClick ? 'menu' : undefined}
          aria-controls={!defaultActionClick && open ? menuId : undefined}
          aria-expanded={!defaultActionClick ? open : undefined}
        >
          {label}
        </Button>
        <Button
          size="small"
          onClick={handleToggle}
          variant="contained"
          id={toggleId}
          aria-label={`${label} menu`}
          aria-controls={open ? menuId : undefined}
          aria-expanded={open}
          aria-haspopup="menu"
        >
          <DropDownIcon />
        </Button>
      </ButtonGroup>
      <Popper
        sx={{
          zIndex: 1
        }}
        open={open}
        anchorEl={anchorRef.current}
        container={dialog ?? undefined}
        popperOptions={dialog ? dialogPopperOptions : undefined}
        role={undefined}
        placement={placement}
      >
        <ClickAwayListener onClickAway={handleClose}>
          <Paper
            ref={menuPaperRef}
            onBlurCapture={(event) => {
              if (
                event.relatedTarget &&
                !event.currentTarget.contains(event.relatedTarget as Node)
              ) {
                focusedMenuElementRef.current = null;
              }
            }}
            onFocusCapture={(event) => {
              focusedMenuElementRef.current = event.target as HTMLElement;
            }}
          >
            <MenuList
              id={menuId}
              aria-labelledby={openerRef.current?.id}
              autoFocus
              autoFocusItem
              onKeyDown={(event) => {
                if (event.key === 'Escape' || event.key === 'Tab') {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                  }
                  setOpen(false);
                  restoreFocus();
                }
              }}
            >
              {options
                .map((option, sourceIndex) => ({ option, sourceIndex }))
                .filter(({ option }) => option?.show !== false)
                .map(({ option, sourceIndex }, index) =>
                  option.isDivider ? (
                    <Divider key={sourceIndex} />
                  ) : (
                    <MenuItem
                      key={sourceIndex}
                      onClick={(event) => {
                        setOpen(false);
                        restoreFocus();
                        option.onClick(event, index);
                      }}
                    >
                      <div style={{ marginRight: '1rem' }}>{option.icon}</div>
                      {option.label}
                    </MenuItem>
                  )
                )}
            </MenuList>
          </Paper>
        </ClickAwayListener>
      </Popper>
    </React.Fragment>
  );
}
