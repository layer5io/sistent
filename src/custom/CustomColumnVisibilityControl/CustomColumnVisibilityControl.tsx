import type { MUIDataTableColumn } from 'mui-datatables';
import React from 'react';
import { Box } from '../../base/Box';
import { Card } from '../../base/Card';
import { Checkbox } from '../../base/Checkbox';
import { ClickAwayListener } from '../../base/ClickAwayListener';
import { FormControlLabel } from '../../base/FormControlLabel';
import { ColumnIcon } from '../../icons';
import { useTheme } from '../../theme';
import { getColumnKey } from '../Helpers/columnKey';
import PopperListener from '../PopperListener';
import { TooltipIcon } from '../TooltipIconButton';

export interface CustomColumnVisibilityControlProps {
  columns: MUIDataTableColumn[];
  customToolsProps: {
    columnVisibility: Record<string, boolean>;
    setColumnVisibility: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  };
  style?: React.CSSProperties;
  id: string;
}

export interface CustomColumn {
  name: string;
  label: string;
  columnKey?: string;
}

export function CustomColumnVisibilityControl({
  columns,
  id,
  customToolsProps,
  style
}: CustomColumnVisibilityControlProps): JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);
  const theme = useTheme();

  const handleOpen = (event: React.MouseEvent<HTMLElement>) => {
    event.stopPropagation();
    setOpen((prev) => !prev);
    if (anchorEl) {
      setAnchorEl(null);
      return;
    }
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
    setOpen(false);
  };

  const handleColumnVisibilityChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    columnKey: string
  ) => {
    e.stopPropagation();
    const { checked } = e.target;
    customToolsProps.setColumnVisibility((prevState) => ({
      ...prevState,
      [columnKey]: checked
    }));
  };

  return (
    <React.Fragment>
      <div id={id}>
        <TooltipIcon
          title="View Columns"
          onClick={handleOpen}
          icon={<ColumnIcon fill={theme.palette.icon.default} />}
          arrow
        />
        <PopperListener
          style={{ ...style, zIndex: 1350 }}
          open={Boolean(anchorEl)}
          anchorEl={anchorEl}
          placement="bottom-end"
          modifiers={[
            {
              name: 'flip',
              options: {
                enabled: false
              }
            },
            {
              name: 'preventOverflow',
              options: {
                enabled: true,
                boundariesElement: 'scrollParent'
              }
            }
          ]}
          // transition
        >
          <Box>
            <ClickAwayListener onClickAway={handleClose}>
              <div>
                <Card
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    padding: '1rem',
                    boxShadow: open ? '0px 4px 8px rgba(0, 0, 0, 0.2)' : 'none',
                    background: theme.palette.background.surfaces
                  }}
                >
                  {columns.map((col) => (
                    <FormControlLabel
                      key={getColumnKey(col)}
                      control={
                        <Checkbox
                          checked={customToolsProps.columnVisibility[getColumnKey(col)]}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                            handleColumnVisibilityChange(e, getColumnKey(col))
                          }
                        />
                      }
                      label={col.label}
                    />
                  ))}
                </Card>
              </div>
            </ClickAwayListener>
          </Box>
        </PopperListener>
      </div>
    </React.Fragment>
  );
}

export default CustomColumnVisibilityControl;
