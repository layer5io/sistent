/** @jest-environment jsdom */
import { render } from '@testing-library/react';
import React from 'react';
import { Table, type TableVariant } from '../base/Table';
import { TableBody } from '../base/TableBody';
import { TableCell } from '../base/TableCell';
import { TableRow } from '../base/TableRow';
import { SistentThemeProvider } from '../theme';

const renderTable = (variant?: TableVariant, size?: 'small' | 'medium') =>
  render(
    <SistentThemeProvider>
      <Table variant={variant} size={size}>
        <TableBody>
          <TableRow>
            <TableCell>a</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </SistentThemeProvider>
  );

// Emotion may insert rules through the CSSOM, which leaves <style> text empty.
const css = () =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .map((rule) => rule.cssText.replace(/\s+/g, ''))
    .join('');

describe('Table variants', () => {
  it('does not forward variant to the DOM', () => {
    const { container } = renderTable('bordered');
    expect(container.querySelector('table')?.hasAttribute('variant')).toBe(false);
  });

  it('forwards the ref to the table element', () => {
    const ref = React.createRef<HTMLTableElement>();
    render(
      <SistentThemeProvider>
        <Table ref={ref} />
      </SistentThemeProvider>
    );
    expect(ref.current?.tagName).toBe('TABLE');
  });

  it('adds stripes only for striped', () => {
    renderTable();
    expect(css()).not.toContain('nth-of-type(even)');
    renderTable('striped');
    expect(css()).toContain('nth-of-type(even)');
  });

  it('adds vertical borders for bordered', () => {
    renderTable('bordered');
    expect(css()).toContain('border-right:1pxsolid');
  });

  it('defaults compact to small cells and respects an explicit size', () => {
    const compact = renderTable('compact');
    expect(compact.container.querySelector('td')?.className).toContain('sizeSmall');
    compact.unmount();
    const medium = renderTable('compact', 'medium');
    expect(medium.container.querySelector('td')?.className).toContain('sizeMedium');
  });
});
