import { styled, useMediaQuery } from '@mui/material';
import { SelectChangeEvent } from '@mui/material/Select';
import React from 'react';
import { Badge } from '../base/Badge';
import { Button } from '../base/Button';
import { ClickAwayListener } from '../base/ClickAwayListener';
import { DateTimePicker } from '../base/DateTimePicker';
import { InputLabel } from '../base/InputLabel';
import { MenuItem } from '../base/MenuItem';
import { Paper } from '../base/Paper';
import { Select } from '../base/Select';
import { FilterIcon } from '../icons';
import { useTheme } from '../theme';
import { subtractDays, subtractMonths, subtractYears } from '../utils/date.utils';
import { BottomSheet } from './BottomSheet';
import PopperListener from './PopperListener';
import { TooltipIcon } from './TooltipIconButton';

export interface FilterColumn {
  name: string;
  options: { label: string; value: string }[];
}

const normalizeFilters = (filters?: Record<string, string> | null): Record<string, string> =>
  Object.entries(filters ?? {}).reduce<Record<string, string>>((acc, [key, value]) => {
    acc[key] = value ?? 'All';
    return acc;
  }, {});

const resolveSelectValue = (
  rawValue: string | undefined,
  options: FilterColumn['options'],
  showAllOption: boolean
): string | undefined => {
  const candidate = rawValue ?? 'All';
  const isValidValue =
    options.some((option) => option.value === candidate) || (candidate === 'All' && showAllOption);
  if (isValidValue) {
    return candidate;
  }
  return options[0]?.value ?? (showAllOption ? 'All' : undefined);
};

export interface DateRange {
  startDate: Date;
  endDate: Date;
}

export interface QuickDateRangeOption {
  label: string;
  getRange: () => DateRange;
}

// Deliberately not `date-fns`: it is an OPTIONAL peer dependency, and this
// module is reached from the package barrel, so a module-scope import of it made
// `import { anything } from '@sistent/sistent'` throw
// `Cannot find module 'date-fns'` for every consumer that took the optional peer
// at its word and did not install it. See the same note on DateTimePicker.
const DEFAULT_QUICK_DATE_RANGES: QuickDateRangeOption[] = [
  {
    label: 'Last 7 days',
    getRange: () => ({ startDate: subtractDays(new Date(), 7), endDate: new Date() })
  },
  {
    label: 'Last 30 days',
    getRange: () => ({ startDate: subtractDays(new Date(), 30), endDate: new Date() })
  },
  {
    label: 'Last 3 months',
    getRange: () => ({ startDate: subtractMonths(new Date(), 3), endDate: new Date() })
  },
  {
    label: 'Last 6 months',
    getRange: () => ({ startDate: subtractMonths(new Date(), 6), endDate: new Date() })
  },
  {
    label: 'Last 1 year',
    getRange: () => ({ startDate: subtractYears(new Date(), 1), endDate: new Date() })
  }
];

export interface UniversalFilterProps {
  filters: Record<string, FilterColumn>;
  selectedFilters: Record<string, string>;
  setSelectedFilters: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  variant: 'filled' | 'standard' | 'outlined';
  handleApplyFilter: (filters?: Record<string, string>) => void;
  showAllOption?: boolean;
  id: string;
  'data-testid'?: string;
  datePicker?: boolean;
  selectedDateRange?: DateRange;
  setSelectedDateRange?: (range: DateRange) => void;
  quickDateRanges?: QuickDateRangeOption[];
}

export const FilterHeader = styled('div')(({ theme }) => ({
  background: theme.palette.surface.tint,
  color: theme.palette.common.white,
  padding: '0.75rem 1rem',
  margin: '-1rem -1rem 1rem -1rem',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center'
}));

function UniversalFilter({
  filters,
  selectedFilters,
  setSelectedFilters,
  variant = 'outlined',
  handleApplyFilter,
  showAllOption = true,
  id,
  'data-testid': testId = 'universal-filter',
  datePicker = false,
  selectedDateRange,
  setSelectedDateRange,
  quickDateRanges = DEFAULT_QUICK_DATE_RANGES
}: UniversalFilterProps): JSX.Element {
  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);
  const [open, setOpen] = React.useState(false);
  const [draftFilters, setDraftFilters] = React.useState<Record<string, string>>(
    normalizeFilters(selectedFilters)
  );

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const activeFilterCount = Object.entries(selectedFilters ?? {}).filter(
    ([filterColumn, value]) => {
      const configuredOptions =
        filters != null && Object.prototype.hasOwnProperty.call(filters, filterColumn)
          ? filters[filterColumn]?.options
          : undefined;
      if (value === '') {
        return Boolean(configuredOptions?.some((option) => option.value === ''));
      }
      if (value === 'All') {
        return (
          !showAllOption && Boolean(configuredOptions?.some((option) => option.value === 'All'))
        );
      }
      return Boolean(value);
    }
  ).length;

  // Track the serialized value rather than the object reference so a parent that
  // passes a new `selectedFilters` reference with unchanged values (e.g. an inline
  // object literal) does not reset the user's in-progress draft selections.
  const serializedSelectedFilters = JSON.stringify(selectedFilters);

  React.useEffect(() => {
    setDraftFilters(normalizeFilters(selectedFilters));
  }, [serializedSelectedFilters]);

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
    setDraftFilters(normalizeFilters(selectedFilters));
    setOpen((prevOpen) => !prevOpen);
  };

  const handleClose = () => {
    setAnchorEl(null);
    setOpen(false);
  };

  const handleQuickRangeChange = (event: SelectChangeEvent<unknown>) => {
    const option = quickDateRanges.find((range) => range.label === event.target.value);
    if (option) {
      setSelectedDateRange?.(option.getRange());
    }
  };

  const handleStartDateChange = (newStartDate: Date | null) => {
    if (!newStartDate || !selectedDateRange) return;
    setSelectedDateRange?.({
      startDate: newStartDate,
      endDate: newStartDate > selectedDateRange.endDate ? newStartDate : selectedDateRange.endDate
    });
  };

  const handleEndDateChange = (newEndDate: Date | null) => {
    if (!newEndDate || !selectedDateRange) return;
    setSelectedDateRange?.({
      startDate:
        newEndDate < selectedDateRange.startDate ? newEndDate : selectedDateRange.startDate,
      endDate: newEndDate
    });
  };

  const handleFilterChange = (event: React.ChangeEvent<{ value: string }>, columnName: string) => {
    const value = event.target.value;
    setDraftFilters((prevFilters) => ({
      ...prevFilters,
      [columnName]: value
    }));
  };

  const handleApplyOnClick = () => {
    const appliedFilters: Record<string, string> = { ...draftFilters };
    for (const filterColumn of Object.keys(filters)) {
      const resolvedValue = resolveSelectValue(
        draftFilters[filterColumn],
        filters[filterColumn].options,
        showAllOption
      );
      if (resolvedValue !== undefined) {
        appliedFilters[filterColumn] = resolvedValue;
      } else {
        delete appliedFilters[filterColumn];
      }
    }
    setSelectedFilters(appliedFilters);
    handleClose();
    handleApplyFilter(appliedFilters);
  };

  const renderFilterContent = (hideHeader = false) => (
    <div>
      {!hideHeader && (
        <FilterHeader data-testid={`${testId}-header`}>
          <h3>Filters: </h3>
        </FilterHeader>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {Object.keys(filters).map((filterColumn) => {
        const options = filters[filterColumn].options;
        // When the "All" option is hidden or a stored value is stale, fall back to the
        // first available option so the Select and Apply stay in sync.
        const selectValue = resolveSelectValue(
          draftFilters[filterColumn],
          options,
          showAllOption
        );
        return (
          <div
            key={filterColumn}
            role="presentation"
            data-testid={`${testId}-filter-group-${filterColumn}`}
          >
            <InputLabel
              id={filters[filterColumn].name}
              data-testid={`${testId}-label-${filterColumn}`}
            >
              {filters[filterColumn].name}
            </InputLabel>
            <Select
              data-testid={`${testId}-select-${filterColumn}`}
              key={filterColumn}
              value={selectValue ?? ''}
              variant={variant}
              onChange={(e: SelectChangeEvent<unknown>) =>
                handleFilterChange(e as React.ChangeEvent<{ value: string }>, filterColumn)
              }
              style={{
                width: '20rem',
                marginBottom: '1rem'
              }}
              slotProps={{
                input: {
                  'aria-label': 'Without label'
                }
              }}
              displayEmpty
            >
              {showAllOption && (
                <MenuItem value="All" data-testid={`${testId}-option-all`}>
                  All
                </MenuItem>
              )}
              {options.map((option) => (
                <MenuItem
                  key={option.value}
                  value={option.value}
                  data-testid={`${testId}-option-${option.value}`}
                >
                  {option.label}
                </MenuItem>
              ))}
            </Select>
          </div>
        );
      })}

      {datePicker && selectedDateRange && setSelectedDateRange && (
        <div role="presentation" data-testid={`${testId}-date-range`}>
          <InputLabel id={`${testId}-quick-range-label`}>Quick Ranges</InputLabel>
          <Select
            data-testid={`${testId}-quick-range-select`}
            value=""
            variant={variant}
            onChange={handleQuickRangeChange}
            style={{ width: '20rem', marginBottom: '1rem' }}
            displayEmpty
          >
            {quickDateRanges.map((option) => (
              <MenuItem key={option.label} value={option.label}>
                {option.label}
              </MenuItem>
            ))}
          </Select>

          <DateTimePicker
            label="Start"
            value={selectedDateRange.startDate}
            onChange={handleStartDateChange}
            data-testid={`${testId}-start-date`}
          />
          <DateTimePicker
            label="End"
            value={selectedDateRange.endDate}
            onChange={handleEndDateChange}
            data-testid={`${testId}-end-date`}
          />
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <Button
          variant="contained"
          onClick={handleApplyOnClick}
          data-testid={`${testId}-apply-btn`}
        >
          Apply
        </Button>
      </div>
      </div>
    </div>
  );

  return (
    <>
      <div id={id} data-testid={testId}>
        <Badge
          badgeContent={activeFilterCount}
          color="primary"
          overlap="circular"
          invisible={activeFilterCount === 0}
        >
          <TooltipIcon
            title="Filter"
            onClick={handleClick}
            icon={<FilterIcon fill={theme.palette.icon.default} />}
            arrow
          />
        </Badge>
        {!isMobile ? (
          <PopperListener
            id={open && anchorEl ? 'transition-popper' : undefined}
            open={open}
            anchorEl={anchorEl}
            placement="bottom-end"
          >
            <ClickAwayListener
              onClickAway={handleClose}
              mouseEvent="onMouseDown"
              touchEvent="onTouchStart"
            >
              <Paper
                sx={{
                  padding: '1rem',
                  paddingTop: '1.8rem',
                  boxShadow: '0px 4px 8px rgba(0, 0, 0, 0.1)',
                  backgroundColor: theme.palette.background.surfaces
                }}
              >
                {renderFilterContent()}
              </Paper>
            </ClickAwayListener>
          </PopperListener>
        ) : (
          <BottomSheet open={open} onClose={handleClose} title="Filters">
            {renderFilterContent(true)}
          </BottomSheet>
        )}
      </div>
    </>
  );
}
export default UniversalFilter;
