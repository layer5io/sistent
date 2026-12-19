import muiDataTables from '@sistent/mui-datatables';
import type { MUIDataTableColumn, MUIDataTableOptions } from 'mui-datatables';
import React, { useCallback } from 'react';
import { Checkbox, Collapse, ListItemIcon, ListItemText, Menu, MenuItem } from '../base';
import { ShareIcon } from '../icons';
import { EllipsisIcon } from '../icons/Ellipsis';
import { FormattedTime } from '../utils';
import { styled, useTheme } from './../theme';
import { ColView } from './Helpers/ResponsiveColumns/responsive-coulmns.tsx';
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

// The zero-minimum track keeps wide columns from stretching the table past its
// parent, so MUIDataTable's own scroll area handles the overflow (#1861).
const TableContainer = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  width: '100%'
});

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
        case 'add': {
          const colToAdd = columns.find((obj) => obj.name === column);
          if (colToAdd) {
            if (colToAdd.options) {
              colToAdd.options.display = true;
              if (updateCols) updateCols([...columns]);
            }
          }
          break;
        }
        case 'remove': {
          const colToRemove = columns.find((obj) => obj.name === column);
          if (colToRemove) {
            if (colToRemove.options) {
              colToRemove.options.display = false;
              if (updateCols) updateCols([...columns]);
            }
          }
          break;
        }
      }
    }
  };

  const updateColumnsEffect = useCallback(() => {
    columns?.forEach((col) => {
      if (typeof col === 'object' && col !== null) {
        if (!col.options) {
          col.options = {};
        }
        col.options.display = columnVisibility && columnVisibility[col.name];

        if (
          [
            'updatedAt',
            'createdAt',
            'deletedAt',
            'lastLoginTime',
            'joinedAt',
            'lastRun',
            'nextRun'
          ].includes(col.name)
        ) {
          col.options.customBodyRender = (value: string | number | boolean | object) => {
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
        }
      }
    });
    if (updateCols) updateCols([...columns]);
  }, [columnVisibility, updateCols]);

  React.useEffect(() => {
    updateColumnsEffect();
  }, [updateColumnsEffect]);

  const components = {
    ExpandButton: () => '',
    Checkbox: Checkbox
  };

  return (
    <TableContainer>
      <MUIDataTable
        columns={tableCols ?? []}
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
    </TableContainer>
  );
};

export default ResponsiveDataTable;
