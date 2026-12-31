import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { SistentThemeProvider } from '../theme';

jest.mock('react-markdown', () => ({ __esModule: true, default: () => null }));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => {} }));
jest.mock('rehype-raw', () => ({ __esModule: true, default: () => {} }));

jest.mock('@sistent/mui-datatables', () => ({
  __esModule: true,
  default: ({ columns }: { columns: { label: string; options?: { display?: boolean } }[] }) => (
    <ul>
      {columns.map((col) => (
        <li key={col.label}>{`${col.label}:${col.options?.display}`}</li>
      ))}
    </ul>
  )
}));

import { CustomColumnVisibilityControl } from '../custom/CustomColumnVisibilityControl/CustomColumnVisibilityControl';
import ResponsiveDataTable from '../custom/ResponsiveDataTable';

const columns = [
  { name: 'status', label: 'Host IP', columnKey: 'hostIP' },
  { name: 'status', label: 'Pod IP', columnKey: 'podIP' },
  { name: 'createdAt', label: 'Created' }
];
const visibility = { hostIP: false, podIP: true, createdAt: true };

const renderWithTheme = (ui: React.ReactElement) =>
  render(<SistentThemeProvider>{ui}</SistentThemeProvider>);

describe('columns that share a name', () => {
  it('are shown and hidden separately', () => {
    renderWithTheme(
      <ResponsiveDataTable
        data={[]}
        columns={columns}
        tableCols={columns}
        columnVisibility={visibility}
      />
    );
    expect(screen.getByText('Host IP:false')).toBeTruthy();
    expect(screen.getByText('Pod IP:true')).toBeTruthy();
  });

  it('are passed to updateCols without changing the input', () => {
    const before = columns.map((col) => ({ ...col }));
    const updateCols = jest.fn();
    renderWithTheme(
      <ResponsiveDataTable
        data={[]}
        columns={columns}
        tableCols={columns}
        updateCols={updateCols}
        columnVisibility={visibility}
      />
    );
    expect(columns).toEqual(before);
    const [hostIP, , created] = updateCols.mock.calls[0][0];
    expect(hostIP.options.display).toBe(false);
    expect(created.options.customBodyRender).toBeDefined();
  });

  it('toggle by columnKey in the visibility control', () => {
    const setColumnVisibility = jest.fn();
    renderWithTheme(
      <CustomColumnVisibilityControl
        id="cols"
        columns={columns}
        customToolsProps={{ columnVisibility: visibility, setColumnVisibility }}
      />
    );
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByLabelText('Host IP'));
    expect(setColumnVisibility.mock.calls[0][0](visibility)).toEqual({
      ...visibility,
      hostIP: true
    });
  });
});
