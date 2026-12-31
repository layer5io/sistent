import muiDataTables from '@sistent/mui-datatables';
import type { MUIDataTableColumn, MUIDataTableOptions } from 'mui-datatables';
import React, { useCallback } from 'react';
import { Checkbox, Collapse, ListItemIcon, ListItemText, Menu, MenuItem } from '../base';
import { ShareIcon } from '../icons';
import { EllipsisIcon } from '../icons/Ellipsis';
import { FormattedTime } from '../utils';
import { styled, useTheme } from './../theme';
import { getColumnKey } from './Helpers/columnKey';
import { ColView } from './Helpers/ResponsiveColumns/responsive-columns';
import { TableAction } from './TableActions';
import { TooltipIcon } from './TooltipIconButton';
import { WidgetEmptyState } from './WidgetEmptyState';

// The package ships CommonJS only. webpack and esbuild hand an `.mjs` importer
// its whole exports object as the default, with the component under `.default`.
const MUIDataTable = (muiDataTables as { default?: typeof muiDataTables }).default ?? muiDataTables;

export const IconWrapper = styled('div', {
  shouldForwardProp: (prop) => prop !== 'disabled'
})<{ disabled?: boolean }>(({ disabled = false }) => ({
  width: 'auto',
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? '0.5' : '1',
  display: 'flex',
  '& svg': {
    cursor: disabled ? 'not-allowed' : 'pointer'
  }
}));

export const DataTableEllipsisMenu: React.FC<{
  actionsList: NonNullable<Column['options']>['actionsList'];
}> = ({ actionsList }) => {
  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);
  const [isSocialShareOpen, setIsSocialShareOpen] = React.useState(false);
  const theme = useTheme();
  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };
  const handleClose = () => {
    setAnchorEl(null);
    setIsSocialShareOpen(false);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleActionClick = (action: any) => {
    if (action.type === 'share-social') {
      setIsSocialShareOpen(!isSocialShareOpen);
    } else {
      if (action.onClick) {
        action.onClick();
      }
      handleClose();
    }
  };

  return (
    <>
      <TooltipIcon
        title="View Actions"
        onClick={handleClick}
        icon={<EllipsisIcon fill={theme.palette.icon.default} />}
        arrow
      />
      <Menu
        id="basic-menu"
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleClose}
        sx={{
          '& .MuiPaper-root': {
            backgroundColor: theme.palette.background.card
          }
        }}
      >
        {actionsList &&
          actionsList.map((action, index) => {
            if (action.type === 'share-social') {
              return [
                <MenuItem
                  key={`${index}-menuitem`}
                  sx={{
                    width: '100%',
                    '&:hover': {
                      backgroundColor: theme.palette.action.hover
                    }
                  }}
                  onClick={() => handleActionClick(action)}
                  disabled={action.disabled}
                >
                  <ListItemIcon>
                    <ShareIcon width={24} height={24} fill={theme.palette.text.primary} />
                  </ListItemIcon>
                  <ListItemText sx={{ color: theme.palette.text.primary }}>
                    {action.title}
                  </ListItemText>
                </MenuItem>,
                <Collapse
                  key={`${index}-collapse`}
                  variant="submenu"
                  in={isSocialShareOpen}
                  unmountOnExit
                >
                  {action.customComponent}
                </Collapse>
              ];
            } else {
              return (
                <IconWrapper key={index} disabled={action.disabled}>
                  <MenuItem
                    sx={{
                      width: '100%',
                      '&:hover': {
                        backgroundColor: theme.palette.action.hover
                      }
                    }}
                    onClick={() => handleActionClick(action)}
                    disabled={action.disabled}
                  >
                    <ListItemIcon>{action.icon}</ListItemIcon>
                    <ListItemText sx={{ color: theme.palette.text.primary }}>
                      {action.title}
                    </ListItemText>
                  </MenuItem>
                </IconWrapper>
              );
            }
          })}
      </Menu>
    </>
  );
};

export interface Column {
  name: string;
  label: string;
  /** Visibility key for columns that share a `name`. Defaults to `name`. */
  columnKey?: string;
  options?: {
    filter?: boolean;
    sort?: boolean;
    searchable?: boolean;
    display?: boolean;
    sortDescFirst?: boolean;
    customBodyRender?: (value: string | number | boolean | object) => JSX.Element;
    actionsList?: TableAction[];
  };
}

export interface ResponsiveDataTableProps {
  data: string[][];
  columns: MUIDataTableColumn[];
  options?: MUIDataTableOptions;
  tableCols?: MUIDataTableColumn[];
  updateCols?: ((columns: MUIDataTableColumn[]) => void) | undefined;
  columnVisibility: Record<string, boolean> | undefined;
  colViews?: ColView[];
  rowsPerPageOptions?: number[] | undefined;
}
const DATE_COLUMNS = [
  'updatedAt',
  'createdAt',
  'deletedAt',
  'lastLoginTime',
  'joinedAt',
  'lastRun',
  'nextRun'
];

const renderDateCell = (value: string | number | boolean | object) => {
  if (value === 'NA' || value === null || value === undefined) {
    return <>{value}</>;
  } else if (typeof value === 'object' && 'Valid' in value) {
    const obj = value as { Valid: boolean; Time: string | undefined };
    if (obj.Valid && obj.Time) {
      return <FormattedTime date={obj.Time} />;
    } else {
      return <>NA</>;
    }
  } else if (typeof value === 'string') {
    return <FormattedTime date={value} />;
  } else {
    return <>{value}</>;
  }
};

const ResponsiveDataTable = ({
  data,
  columns,
  options = {},
  tableCols,
  updateCols,
  columnVisibility,
  rowsPerPageOptions = [10, 25, 50, 100],
  ...props
}: ResponsiveDataTableProps): JSX.Element => {
  // Returns a copy, so the caller's column objects are never modified.
  const prepareColumn = useCallback(
    (col: MUIDataTableColumn): MUIDataTableColumn => {
      if (typeof col !== 'object' || col === null) return col;

      const prepared = { ...col, options: { ...col.options } };

      if (columnVisibility) {
        prepared.options.display = columnVisibility[getColumnKey(col)];
      }

      if (DATE_COLUMNS.includes(col.name)) {
        prepared.options.customBodyRender = renderDateCell;
      }

      return prepared;
    },
    [columnVisibility]
  );

  const textLabels = options?.textLabels || {};
  const bodyTextLabels = textLabels.body || {};

  const noMatchMessage =
    typeof bodyTextLabels.noMatch === 'string' ? bodyTextLabels.noMatch : 'No data available';

  const updatedOptions = {
    ...options,
    textLabels: {
      ...textLabels,
      body: {
        ...bodyTextLabels,
        noMatch: <WidgetEmptyState message={noMatchMessage} />
      }
    },
    print: false,
    download: false,
    search: false,
    filter: false,
    viewColumns: false,
    rowsPerPageOptions: rowsPerPageOptions,
    onViewColumnsChange: (column: string, action: string) => {
      switch (action) {
        case 'add':
        case 'remove':
          updateCols?.(
            columns.map((col) => {
              const prepared = prepareColumn(col);
              if (typeof prepared !== 'object' || prepared.name !== column) return prepared;
              return { ...prepared, options: { ...prepared.options, display: action === 'add' } };
            })
          );
          break;
      }
    }
  };

  const preparedColumns = React.useMemo(
    () => new Map(columns?.map((col) => [col, prepareColumn(col)])),
    [columns, prepareColumn]
  );

  // `columns` is left out of the dependencies: callers that rebuild it on each
  // render would otherwise loop through `updateCols`.
  React.useEffect(() => {
    if (updateCols) updateCols(columns.map(prepareColumn));
  }, [prepareColumn, updateCols]);

  const components = {
    ExpandButton: () => '',
    Checkbox: Checkbox
  };

  return (
    <MUIDataTable
      columns={(tableCols ?? []).map((col) => preparedColumns.get(col) ?? col)}
      data={data || []}
      title={undefined}
      components={components}
      options={{
        ...updatedOptions,
        elevation: 0,
        enableNestedDataAccess: '.'
      }}
      {...props}
    />
  );
};

export default ResponsiveDataTable;
