/** @jest-environment jsdom */
import { render } from '@testing-library/react';
import React from 'react';
import { Table, type TableVariant } from '../base/Table';
import { TableBody } from '../base/TableBody';
import { TableCell } from '../base/TableCell';
import { TableRow } from '../base/TableRow';
import { createCustomTheme, SistentThemeProvider } from '../theme';

const renderTable = (
  variant?: TableVariant,
  ref?: React.Ref<HTMLTableElement>,
  nested = false,
  size?: 'small' | 'medium'
) => {
  const { container } = render(
    <SistentThemeProvider>
      <Table variant={variant} ref={ref} size={size}>
        <TableBody>
          {['first', 'second'].map((row, index) => (
            <TableRow key={row}>
              <TableCell>
                {nested && index === 0 ? (
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell>inner first</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>inner second</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                ) : (
                  'a'
                )}
              </TableCell>
              <TableCell>b</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SistentThemeProvider>
  );
  return {
    table: container.querySelector('table')!,
    rows: container.querySelectorAll('table > tbody > tr'),
    cells: container.querySelectorAll('table > tbody > tr > td')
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

const styleRules = () =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule);

const matchingRule = (element: Element, property: string, value: string) =>
  styleRules().some(
    (rule) => rule.style.getPropertyValue(property) === value && element.matches(rule.selectorText)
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
    const striped = renderTable('striped', undefined, true);
    const hoverColor = createCustomTheme('light').palette.action.hover;
    expect(matchingRule(striped.rows[1], 'background-color', hoverColor)).toBe(true);
    expect(matchingRule(striped.rows[0], 'background-color', hoverColor)).toBe(false);
    const innerRows = striped.table.querySelectorAll('table table > tbody > tr');
    expect(matchingRule(innerRows[1], 'background-color', hoverColor)).toBe(false);
  });

  it('scopes bordered cell dividers to the outer table', () => {
    const { table, cells } = renderTable('bordered', undefined, true);
    const dividerColor = createCustomTheme('light').palette.icon.disabled;
    expect(getComputedStyle(table).borderTopWidth).toBe('1px');
    expect(matchingRule(cells[0], 'border-right', `1px solid ${dividerColor}`)).toBe(true);
    expect(matchingRule(cells[1], 'border-right', `1px solid ${dividerColor}`)).toBe(false);
    const innerCell = table.querySelector('table table td')!;
    expect(matchingRule(innerCell, 'border-right', `1px solid ${dividerColor}`)).toBe(false);
  });

  it('scopes compact padding to outer cells and keeps the documented sizes', () => {
    const ordinary = renderTable();
    const compact = renderTable('compact', undefined, true);
    const compactMedium = renderTable('compact', undefined, false, 'medium');
    expect(ordinary.table.classList.contains('MuiTable-sizeMedium')).toBe(true);
    expect(compact.table.classList.contains('MuiTable-sizeSmall')).toBe(true);
    expect(compactMedium.table.classList.contains('MuiTable-sizeMedium')).toBe(true);
    expect(hasRulePadding(ordinary.cells[0], '4px 8px')).toBe(false);
    expect(hasRulePadding(compact.cells[0], '4px 8px')).toBe(true);
    const innerCell = compact.table.querySelector('table table td')!;
    expect(hasRulePadding(innerCell, '4px 8px')).toBe(false);
  });
});
