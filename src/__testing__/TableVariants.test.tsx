/** @jest-environment jsdom */
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { render } from '@testing-library/react';
import React from 'react';
import { Table, type TableProps } from '../base/Table';
import { TableBody } from '../base/TableBody';
import { TableCell } from '../base/TableCell';
import { TableRow } from '../base/TableRow';
import { createCustomTheme, SistentThemeProvider } from '../theme';

// A default table is nested in the first cell to check that variants do not leak into it.
const renderTable = (props: TableProps = {}, ref?: React.Ref<HTMLTableElement>) => {
  const { container } = render(
    <SistentThemeProvider>
      <Table {...props} ref={ref}>
        <TableBody>
          <TableRow>
            <TableCell>
              <Table>
                <TableBody>
                  <TableRow>
                    <TableCell>inner a</TableCell>
                    <TableCell>inner b</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>inner c</TableCell>
                    <TableCell>inner d</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableCell>
            <TableCell>b</TableCell>
          </TableRow>
          <TableRow>
            <TableCell>c</TableCell>
            <TableCell>d</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </SistentThemeProvider>
  );
  const [outer, inner] = Array.from(container.querySelectorAll('table'));
  const parts = (table: HTMLTableElement) => {
    const rows = Array.from(table.tBodies[0].rows);
    return { rows, cells: rows.flatMap((row) => Array.from(row.cells)) };
  };
  return { table: outer, outer: parts(outer), inner: parts(inner) };
};

// jsdom does not rank selectors by specificity, so ask which rules apply to an element.
const hasRule = (element: Element, property: string, value: string) =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .some(
      (rule) =>
        rule instanceof CSSStyleRule &&
        rule.style.getPropertyValue(property) === value &&
        element.matches(rule.selectorText)
    );

const theme = createCustomTheme('light');

describe('Table variants', () => {
  it('does not forward variant to the DOM', () => {
    expect(renderTable({ variant: 'bordered' }).table.hasAttribute('variant')).toBe(false);
  });

  it('forwards the ref to the table element', () => {
    const ref = React.createRef<HTMLTableElement>();
    const { table } = renderTable({}, ref);
    expect(ref.current).toBe(table);
  });

  it('shades even body rows only when striped, and not in a nested table', () => {
    const hover = theme.palette.action.hover;
    const shaded = (row: Element) => hasRule(row, 'background-color', hover);
    const plain = renderTable();
    const striped = renderTable({ variant: 'striped' });

    expect(shaded(plain.outer.rows[1])).toBe(false);
    expect(shaded(striped.outer.rows[0])).toBe(false);
    expect(shaded(striped.outer.rows[1])).toBe(true);
    expect(shaded(striped.inner.rows[1])).toBe(false);
  });

  it('adds cell dividers only when bordered, and not in a nested table', () => {
    const divider = `1px solid ${theme.palette.icon.disabled}`;
    const divided = (cell: Element) => hasRule(cell, 'border-right', divider);
    const plain = renderTable();
    const bordered = renderTable({ variant: 'bordered' });

    expect(divided(plain.outer.cells[0])).toBe(false);
    expect(divided(bordered.outer.cells[0])).toBe(true);
    expect(divided(bordered.inner.cells[0])).toBe(false);
  });

  it('tightens padding only when compact, and not in a nested table', () => {
    const tight = (cell: Element) => hasRule(cell, 'padding', '4px 8px');
    const plain = renderTable();
    const compact = renderTable({ variant: 'compact' });

    expect(tight(plain.outer.cells[0])).toBe(false);
    expect(tight(compact.outer.cells[0])).toBe(true);
    expect(tight(compact.inner.cells[0])).toBe(false);
  });

  it('defaults compact to small cells and respects an explicit size', () => {
    const cellClass = (props: TableProps) => renderTable(props).outer.cells[1].className;

    expect(cellClass({})).toContain('MuiTableCell-sizeMedium');
    expect(cellClass({ variant: 'compact' })).toContain('MuiTableCell-sizeSmall');
    expect(cellClass({ variant: 'compact', size: 'medium' })).toContain('MuiTableCell-sizeMedium');
  });

  it('renders non-bordered variants without a Sistent theme', () => {
    (['default', 'striped', 'compact'] as const).forEach((variant) => {
      expect(() => render(<Table variant={variant} />)).not.toThrow();
    });
  });

  it("keeps a theme's default table size unless compact or size says otherwise", () => {
    const theme = createTheme({ components: { MuiTable: { defaultProps: { size: 'small' } } } });
    const cellClass = (props: TableProps) =>
      render(
        <ThemeProvider theme={theme}>
          <Table {...props}>
            <TableBody>
              <TableRow>
                <TableCell>a</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </ThemeProvider>
      ).container.querySelector('td')!.className;

    expect(cellClass({})).toContain('MuiTableCell-sizeSmall');
    expect(cellClass({ size: 'medium' })).toContain('MuiTableCell-sizeMedium');
  });
});
