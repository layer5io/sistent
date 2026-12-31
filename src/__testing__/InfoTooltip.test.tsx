import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import CollapsibleSection from '../custom/CatalogDetail/CollapsibleSection';
import { InfoTooltip } from '../custom/CustomTooltip';
import { SistentThemeProvider } from '../theme';

// CustomTooltip renders its string titles through the Markdown module, which
// is ESM-only and not transformed by this jest setup. The tooltip's content
// rendering is not what this file exercises.
jest.mock('../custom/Markdown', () => ({
  RenderMarkdownTooltip: ({ content }: { content: string }) => <>{content}</>
}));

const renderWithTheme = (ui: React.ReactElement) =>
  render(<SistentThemeProvider>{ui}</SistentThemeProvider>);

describe('InfoTooltip', () => {
  it('renders a focusable non-button-element trigger so the tooltip opens on keyboard focus', async () => {
    renderWithTheme(<InfoTooltip helpText="Helpful details" />);

    const trigger = screen.getByRole('button', { name: 'Helpful details' });

    expect(trigger.tagName).toBe('SPAN');
    expect(trigger.tabIndex).toBeGreaterThanOrEqual(0);
    await act(async () => {
      trigger.focus();
    });
    expect(await screen.findByRole('tooltip')).not.toBeNull();
  });

  it('works as a sibling control next to a native button without triggering it', () => {
    const onTabClick = jest.fn();
    renderWithTheme(
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <button type="button" onClick={onTabClick}>
          Tab Label
        </button>
        <InfoTooltip helpText="Tab help text" />
      </div>
    );

    const tabButton = screen.getByRole('button', { name: 'Tab Label' });
    const infoTrigger = screen.getByRole('button', { name: 'Tab help text' });

    expect(tabButton.contains(infoTrigger)).toBe(false);
    expect(infoTrigger.tagName).toBe('SPAN');

    fireEvent.click(infoTrigger);
    fireEvent.keyDown(infoTrigger, { key: 'Enter' });
    fireEvent.keyUp(infoTrigger, { key: 'Enter' });
    fireEvent.keyDown(infoTrigger, { key: ' ' });
    fireEvent.keyUp(infoTrigger, { key: ' ' });
    expect(onTabClick).not.toHaveBeenCalled();
  });

  it('inherits color from its parent container', () => {
    renderWithTheme(
      <div style={{ color: 'rgb(255, 0, 0)' }}>
        <InfoTooltip helpText="Colored help" />
      </div>
    );

    const trigger = screen.getByRole('button', { name: 'Colored help' });
    // jsdom does not resolve CSS `inherit` to the parent's computed color; verify
    // the trigger inherits rather than resetting to a fixed color (as native <button> does).
    expect(window.getComputedStyle(trigger).color).toBe('inherit');
  });

  it('exposes an accessible name so screen readers announce the trigger', () => {
    renderWithTheme(<InfoTooltip helpText="Helpful details" />);

    expect(screen.getByRole('button', { name: 'Helpful details' })).not.toBeNull();
  });

  it('strips Markdown link syntax from string helpText when building the accessible name', () => {
    renderWithTheme(
      <InfoTooltip
        helpText="Learn more here. [Browse all learning paths](/academy/api_(v1))"
      />
    );

    expect(
      screen.getByRole('button', { name: 'Learn more here. Browse all learning paths' })
    ).not.toBeNull();
  });

  it('uses custom aria-label when provided and preserves it after opening on focus', async () => {
    const conflictingTooltipProps = { describeChild: false };
    renderWithTheme(
      <InfoTooltip
        helpText="A different tooltip title"
        aria-label="Custom help label"
        {...conflictingTooltipProps}
      />
    );

    const trigger = screen.getByRole('button', { name: 'Custom help label' });
    await act(async () => {
      trigger.focus();
    });
    expect(await screen.findByRole('tooltip')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Custom help label' })).not.toBeNull();
  });

  it('falls back to default label when helpText is not a string and no aria-label is provided', () => {
    renderWithTheme(<InfoTooltip helpText={<div>Complex React Node</div>} />);

    expect(screen.getByRole('button', { name: 'More information' })).not.toBeNull();
  });

  it('keeps InfoTooltip outside SideTitleButton in CollapsibleSection so activating it does not toggle', () => {
    const onToggle = jest.fn();
    renderWithTheme(
      <CollapsibleSection
        title="Learning Paths"
        isOpen={false}
        onToggle={onToggle}
        items={[]}
        renderItem={(item) => <div>{item}</div>}
        emptyState="Empty"
        tooltip="Section help [Learn more](/docs)"
      />
    );

    const toggleButton = screen.getByRole('button', { name: 'Learning Paths' });
    const infoTrigger = screen.getByRole('button', { name: 'Section help Learn more' });

    expect(toggleButton.contains(infoTrigger)).toBe(false);

    fireEvent.click(infoTrigger);
    expect(onToggle).not.toHaveBeenCalled();

    fireEvent.keyDown(infoTrigger, { key: 'Enter' });
    fireEvent.keyUp(infoTrigger, { key: 'Enter' });
    expect(onToggle).not.toHaveBeenCalled();

    fireEvent.click(toggleButton);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
