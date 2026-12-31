import { Table as MuiTable, type TableProps as MuiTableProps } from '@mui/material';
import { styled, type Theme } from '@mui/material/styles';
import React from 'react';

export type TableVariant = 'default' | 'bordered' | 'striped' | 'compact';

export type TableProps<
  RootComponent extends React.ElementType = 'table',
  AdditionalProps = object
> = MuiTableProps<RootComponent, AdditionalProps> & {
  /**
   * Visual style of the table: `default` leaves the existing styles unchanged,
   * `bordered` adds cell dividers, `striped` shades even body rows with the
   * theme hover color, and `compact` reduces cell padding to 4px 8px and
   * defaults the table size to small. Defaults to `default`.
   */
  variant?: TableVariant;
};

// Child selectors keep a variant from leaking into tables nested inside a cell.
const ROW = '& > * > .MuiTableRow-root';
const CELL = `${ROW} > .MuiTableCell-root`;

const variantStyles = (theme: Theme, variant: TableVariant) => {
  switch (variant) {
    case 'bordered': {
      // Same colour the theme uses for the horizontal cell borders.
      const border = `1px solid ${theme.palette.icon.disabled}`;

      return {
        border,
        [CELL]: { borderRight: border },
        [`${CELL}:last-child`]: { borderRight: 0 },
        // The table's own border already closes the last row.
        '& > :last-child > .MuiTableRow-root:last-child > .MuiTableCell-root': {
          borderBottom: 0
        }
      };
    }
    case 'striped':
      return {
        '& > .MuiTableBody-root > .MuiTableRow-root:nth-of-type(even):not(.Mui-selected)': {
          backgroundColor: theme.palette.action.hover
        },
        // Keep <TableRow hover> visible on striped rows.
        '& > .MuiTableBody-root > .MuiTableRow-root.MuiTableRow-hover:not(.Mui-selected):hover': {
          backgroundColor: theme.palette.action.selected
        }
      };
    case 'compact':
      return {
        // Checkbox and padding="none" cells keep their own spacing.
        [`${CELL}:not(.MuiTableCell-paddingNone):not(.MuiTableCell-paddingCheckbox)`]: {
          padding: '4px 8px'
        }
      };
    default:
      return {};
  }
};

const StyledTable = styled(MuiTable, {
  shouldForwardProp: (prop) => prop !== 'variant'
})<TableProps>(({ theme, variant = 'default' }) => variantStyles(theme, variant));

export const Table = React.forwardRef<HTMLTableElement, TableProps>(function Table(
  { variant = 'default', size, ...props },
  ref
) {
  return (
    <StyledTable
      {...props}
      ref={ref}
      variant={variant}
      // Left unset outside compact so a theme's MuiTable default size still applies.
      size={size ?? (variant === 'compact' ? 'small' : undefined)}
    />
  );
});

export default Table;
