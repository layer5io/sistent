/** @jest-environment jsdom */
import { render } from '@testing-library/react';
import React from 'react';
import { Table, type TableVariant } from '../base/Table';
import { TableBody } from '../base/TableBody';
import { TableCell } from '../base/TableCell';
import { TableRow } from '../base/TableRow';
import { createCustomTheme, SistentThemeProvider } from '../theme';

const renderTable = (variant?: TableVariant, ref?: React.Ref<HTMLTableElement>) => {
  const { container } = render(
    <SistentThemeProvider>
      <Table variant={variant} ref={ref}>
        <TableBody>
          {['first', 'second'].map((row) => (
            <TableRow key={row}>
              <TableCell>a</TableCell>
              <TableCell>b</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SistentThemeProvider>
  );
  return {
    table: container.querySelector('table')!,
    rows: container.querySelectorAll('tr'),
    cells: container.querySelectorAll('td')
  };
};

// jsdom does not rank selectors by specificity, so getComputedStyle reports the
// wrong padding here. Ask which rules apply to the element instead.
const hasRulePadding = (element: Element, padding: string) =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .some(
      (rule) =>
        rule instanceof CSSStyleRule &&
        rule.style.padding === padding &&
        element.matches(rule.selectorText)
    );

const ruleBackgroundColor = (element: Element) =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .find(
      (rule) =>
        rule instanceof CSSStyleRule &&
        rule.style.backgroundColor &&
        document.querySelectorAll(rule.selectorText).length > 0 &&
        Array.from(document.querySelectorAll(rule.selectorText)).includes(element)
    );

describe('Table variants', () => {
  it('does not forward variant to the DOM', () => {
    expect(renderTable('bordered').table.hasAttribute('variant')).toBe(false);
  });

  it('forwards the ref to the table element', () => {
    const ref = React.createRef<HTMLTableElement>();
    const { table } = renderTable(undefined, ref);
    expect(ref.current).toBe(table);
  });

  it('shades even body rows with the theme hover color only when striped', () => {
    const plain = renderTable();
    const striped = renderTable('striped');
    const hoverColor = createCustomTheme('light').palette.action.hover;
    const backgroundRule = (row: Element) => ruleBackgroundColor(row) as CSSStyleRule | undefined;
    expect(backgroundRule(plain.rows[0])).toBeUndefined();
    expect(backgroundRule(plain.rows[1])).toBeUndefined();
    expect(backgroundRule(striped.rows[0])).toBeUndefined();
    expect(backgroundRule(striped.rows[1])?.style.backgroundColor).toBe(hoverColor);
  });

  it('draws a divider between bordered cells but not after the last one', () => {
    const { table, cells } = renderTable('bordered');
    expect(getComputedStyle(table).borderTopWidth).toBe('1px');
    expect(getComputedStyle(cells[0]).borderRightWidth).toBe('1px');
    expect(getComputedStyle(cells[1]).borderRightWidth).not.toBe('1px');
  });

  it('applies tighter cell spacing only when compact', () => {
    expect(hasRulePadding(renderTable().cells[0], '4px 8px')).toBe(false);
    expect(hasRulePadding(renderTable('compact').cells[0], '4px 8px')).toBe(true);
  });
});
