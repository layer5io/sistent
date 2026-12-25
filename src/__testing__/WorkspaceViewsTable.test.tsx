import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MESHERY_CLOUD_PROD } from '../constants/constants';
import WorkspaceViewsTable from '../custom/Workspaces/WorkspaceViewsTable';
import { SistentThemeProvider } from '../theme';

type StubColumn = {
  name: string;
  options?: {
    customBodyRender?: (value: unknown, tableMeta: Record<string, unknown>) => React.ReactNode;
  };
};

// The real datatable cannot be loaded by jest here: it imports react-dnd, which is ESM only and
// is not in the transform allowlist of jest.config.js. This stub hands every column's
// customBodyRender the same tableMeta shape the datatable does: the cell value, the row as an
// array in column order (rowData), the position of the row (rowIndex) and the data that was
// passed in (tableData, one object per row).
jest.mock('../custom/ResponsiveDataTable', () => ({
  __esModule: true,
  IconWrapper: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  default: ({ columns, data }: { columns: StubColumn[]; data?: Record<string, unknown>[] }) => (
    <div>
      {(data ?? []).map((row, rowIndex) => {
        const rowData = columns.map((column) => row[column.name]);
        return (
          <div key={String(row.id)}>
            {columns.map((column, columnIndex) => (
              <React.Fragment key={column.name}>
                {column.options?.customBodyRender?.(rowData[columnIndex], {
                  rowIndex,
                  columnIndex,
                  rowData,
                  tableData: data
                })}
              </React.Fragment>
            ))}
          </div>
        );
      })}
    </div>
  )
}));

const ADA_ID = '11111111-1111-4111-8111-111111111111';
const GRACE_ID = '22222222-2222-4222-8222-222222222222';

// The views the workspace query returns: one object per view, with its author in `userId`.
const views = [
  {
    id: 'view-1',
    name: 'Ingress',
    userId: ADA_ID,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    avatarUrl: 'https://example.com/ada.png',
    visibility: 'private'
  },
  {
    id: 'view-2',
    name: 'Egress',
    userId: GRACE_ID,
    firstName: 'Grace',
    lastName: 'Hopper',
    email: 'grace@example.com',
    avatarUrl: 'https://example.com/grace.png',
    visibility: 'public'
  }
];

// The same object on every render: the assignment hook re-runs an effect when it changes.
const viewsResult = (rows: Record<string, unknown>[]) => ({
  data: { views: rows, totalCount: rows.length },
  refetch: jest.fn()
});
let viewsQueryResult = viewsResult(views);
const useViewsQuery = () => viewsQueryResult;
const useMutation = () => [jest.fn()];

const renderTable = () =>
  render(
    <SistentThemeProvider initialMode="light">
      <WorkspaceViewsTable
        workspaceId="workspace-1"
        workspaceName="Platform"
        useGetViewsOfWorkspaceQuery={useViewsQuery}
        useUnassignViewFromWorkspaceMutation={useMutation}
        useAssignViewToWorkspaceMutation={useMutation}
        isRemoveAllowed
        isAssignAllowed
        handleShowDetails={() => undefined}
      />
    </SistentThemeProvider>
  );

describe('WorkspaceViewsTable author column', () => {
  let openSpy: jest.SpyInstance;

  beforeEach(() => {
    openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    openSpy.mockRestore();
  });

  test.each([
    ['Ada Lovelace', ADA_ID],
    ['Grace Hopper', GRACE_ID]
  ])('opens the profile of the view author %s', (author, userId) => {
    renderTable();

    fireEvent.click(screen.getByAltText(author));

    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledWith(`${MESHERY_CLOUD_PROD}/user/${userId}`);
  });

  test('does not open a profile for a view without an author id', () => {
    viewsQueryResult = viewsResult([{ ...views[0], id: 'view-3', userId: undefined }]);
    try {
      renderTable();

      fireEvent.click(screen.getByAltText('Ada Lovelace'));

      expect(openSpy).not.toHaveBeenCalled();
    } finally {
      viewsQueryResult = viewsResult(views);
    }
  });
});
