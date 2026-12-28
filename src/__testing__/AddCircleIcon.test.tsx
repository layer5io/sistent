import { render } from '@testing-library/react';
import React from 'react';
import { AddCircleIcon } from '../icons';
import { SistentThemeProviderWithoutBaseLine } from '../theme';

const OUTLINED_PATH =
  'M26 14h-4v8h-8v4h8v8h4v-8h8v-4h-8v-8zm-2-10c-11.05 0-20 8.95-20 20s8.95 20 20 20 20-8.95 20-20-8.95-20-20-20zm0 36c-8.82 0-16-7.18-16-16s7.18-16 16-16 16 7.18 16 16-7.18 16-16 16z';

const FILLED_PATH =
  'M24 4C12.95 4 4 12.95 4 24s8.95 20 20 20 20-8.95 20-20S35.05 4 24 4zm10 22h-8v8h-4v-8h-8v-4h8v-8h4v8h8v4z';

function renderWithTheme(ui: React.ReactElement) {
  return render(<SistentThemeProviderWithoutBaseLine>{ui}</SistentThemeProviderWithoutBaseLine>);
}

describe('AddCircleIcon', () => {
  it('defaults to the existing outlined geometry, dimensions, viewBox, and fill', () => {
    const { container } = renderWithTheme(<AddCircleIcon />);
    const svg = container.querySelector('svg');
    const path = container.querySelector('path');

    expect(svg).not.toBeNull();
    expect(path).not.toBeNull();
    expect(svg!.getAttribute('width')).toBe('24');
    expect(svg!.getAttribute('height')).toBe('24');
    expect(svg!.getAttribute('viewBox')).toBe('0 0 48 48');
    expect(svg!.hasAttribute('variant')).toBe(false);
    expect(path!.getAttribute('d')).toBe(OUTLINED_PATH);
    expect(path!.getAttribute('fill')).toBe('currentColor');
    expect(path!.hasAttribute('fill-rule')).toBe(false);
  });

  it('renders the same outlined geometry when variant="outlined" is passed explicitly', () => {
    const { container } = renderWithTheme(<AddCircleIcon variant="outlined" />);
    const svg = container.querySelector('svg');
    const path = container.querySelector('path');

    expect(svg).not.toBeNull();
    expect(path).not.toBeNull();
    expect(svg!.hasAttribute('variant')).toBe(false);
    expect(path!.getAttribute('d')).toBe(OUTLINED_PATH);
    expect(path!.getAttribute('fill')).toBe('currentColor');
    expect(path!.hasAttribute('fill-rule')).toBe(false);
  });

  it('renders a distinct filled disc with an evenodd transparent cutout for variant="filled"', () => {
    const { container } = renderWithTheme(<AddCircleIcon variant="filled" />);
    const svg = container.querySelector('svg');
    const path = container.querySelector('path');

    expect(svg).not.toBeNull();
    expect(path).not.toBeNull();
    expect(svg!.getAttribute('width')).toBe('24');
    expect(svg!.getAttribute('height')).toBe('24');
    expect(svg!.getAttribute('viewBox')).toBe('0 0 48 48');
    expect(svg!.hasAttribute('variant')).toBe(false);
    expect(path!.getAttribute('d')).toBe(FILLED_PATH);
    expect(path!.getAttribute('d')).not.toBe(OUTLINED_PATH);
    expect(path!.getAttribute('fill')).toBe('currentColor');
    expect(path!.getAttribute('fill-rule')).toBe('evenodd');
  });

  it.each(['outlined', 'filled'] as const)(
    'applies custom width, height, and fill on the %s variant',
    (variant) => {
      const { container } = renderWithTheme(
        <AddCircleIcon variant={variant} width={32} height={16} fill="#00B39F" />
      );
      const svg = container.querySelector('svg');
      const path = container.querySelector('path');

      expect(svg).not.toBeNull();
      expect(path).not.toBeNull();
      expect(svg!.getAttribute('width')).toBe('32');
      expect(svg!.getAttribute('height')).toBe('16');
      expect(svg!.hasAttribute('variant')).toBe(false);
      expect(path!.getAttribute('fill')).toBe('#00B39F');
    }
  );

  it.each(['outlined', 'filled'] as const)(
    'forwards className, ARIA, data, and SVG override props on the %s variant without leaking variant',
    (variant) => {
      const { container } = renderWithTheme(
        <AddCircleIcon
          variant={variant}
          className="custom-add-icon"
          aria-label="Add item"
          role="img"
          data-testid="add-circle"
          viewBox="0 0 48 48"
          focusable="false"
        />
      );
      const svg = container.querySelector('svg');

      expect(svg).not.toBeNull();
      expect(svg!.getAttribute('class')).toBe('custom-add-icon');
      expect(svg!.getAttribute('aria-label')).toBe('Add item');
      expect(svg!.getAttribute('role')).toBe('img');
      expect(svg!.getAttribute('data-testid')).toBe('add-circle');
      expect(svg!.getAttribute('viewBox')).toBe('0 0 48 48');
      expect(svg!.getAttribute('focusable')).toBe('false');
      expect(svg!.hasAttribute('variant')).toBe(false);
    }
  );

  it('allows spread SVG attributes such as viewBox to override the default', () => {
    const { container } = renderWithTheme(
      <AddCircleIcon variant="filled" viewBox="2 2 44 44" aria-hidden="true" />
    );
    const svg = container.querySelector('svg');

    expect(svg).not.toBeNull();
    expect(svg!.getAttribute('viewBox')).toBe('2 2 44 44');
    expect(svg!.getAttribute('aria-hidden')).toBe('true');
  });
});
