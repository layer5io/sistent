/* eslint-disable @typescript-eslint/no-explicit-any */
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

jest.mock('@mui/material', () => ({
  ...jest.requireActual('@mui/material'),
  useMediaQuery: () => false
}));

jest.mock('../base/Button', () => ({
  Button: ({ children, onClick, ...props }: any) => (
    <button onClick={onClick} {...props}>
      {children}
    </button>
  )
}));

jest.mock('../base/ClickAwayListener', () => ({
  ClickAwayListener: ({ children }: any) => <div>{children}</div>
}));

jest.mock('../base/InputLabel', () => ({
  InputLabel: ({ children, ...props }: any) => <label {...props}>{children}</label>
}));

jest.mock('../base/MenuItem', () => ({
  MenuItem: ({ children, value, ...props }: any) => (
    <option value={value} {...props}>
      {children}
    </option>
  )
}));

jest.mock('../base/Paper', () => ({
  Paper: ({ children, ...props }: any) => <div {...props}>{children}</div>
}));

jest.mock('../base/Select', () => ({
  Select: ({ children, value, onChange, 'data-testid': dataTestId }: any) => (
    // No MenuProps — the Select menu should portal to document.body (default)
    // so it positions correctly outside the Popper container.
    <select
      data-testid={dataTestId}
      value={value}
      onChange={(event: React.ChangeEvent<HTMLSelectElement>) =>
        onChange?.({ target: { value: event.target.value } })
      }
    >
      {children}
    </select>
  )
}));

jest.mock('../custom/PopperListener', () => ({
  __esModule: true,
  default: ({ children, open }: any) => (open ? <div>{children}</div> : null)
}));

jest.mock('../base/Badge', () => ({
  Badge: ({ children, badgeContent, invisible }: any) => (
    <div data-testid="filter-badge" data-content={badgeContent} data-invisible={String(invisible)}>
      {children}
    </div>
  )
}));

jest.mock('../custom/TooltipIconButton', () => ({
  TooltipIcon: ({ onClick, title }: any) => (
    <button aria-label={title} onClick={onClick}>
      {title}
    </button>
  )
}));

jest.mock('../base/DateTimePicker', () => ({
  DateTimePicker: ({ label, value, onChange, 'data-testid': testId }: any) => (
    <input
      aria-label={label}
      data-testid={testId}
      value={value instanceof Date ? value.toISOString() : ''}
      onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
        onChange(new Date(event.target.value))
      }
    />
  )
}));

import UniversalFilter from '../custom/UniversalFilter';
import { SistentThemeProvider } from '../theme';

const renderWithTheme = (ui: React.ReactElement) =>
  render(<SistentThemeProvider>{ui}</SistentThemeProvider>);

describe('UniversalFilter', () => {
  it('commits the latest draft filters only when Apply is clicked', () => {
    const setSelectedFilters = jest.fn();
    const handleApplyFilter = jest.fn();

    renderWithTheme(
      <UniversalFilter
        filters={{
          status: {
            name: 'Status',
            options: [{ label: 'Enabled', value: 'enabled' }]
          }
        }}
        selectedFilters={{ status: 'All' }}
        setSelectedFilters={setSelectedFilters}
        handleApplyFilter={handleApplyFilter}
        variant="outlined"
        id="users-filter"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

    const select = screen.getByTestId('universal-filter-select-status');

    fireEvent.change(select, { target: { value: 'enabled' } });

    expect(setSelectedFilters).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(setSelectedFilters).toHaveBeenCalledWith({ status: 'enabled' });
    expect(handleApplyFilter).toHaveBeenCalledWith({ status: 'enabled' });
  });

  it('does not render date range controls when datePicker is not enabled', () => {
    renderWithTheme(
      <UniversalFilter
        filters={{}}
        selectedFilters={{}}
        setSelectedFilters={jest.fn()}
        handleApplyFilter={jest.fn()}
        variant="outlined"
        id="events-filter"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

    expect(screen.queryByTestId('universal-filter-quick-range-select')).toBeNull();
    expect(screen.queryByTestId('universal-filter-start-date')).toBeNull();
  });

  it('applies a quick date range immediately, without requiring Apply', () => {
    const setSelectedDateRange = jest.fn();
    const lastWeekRange = {
      startDate: new Date('2024-01-01T00:00:00.000Z'),
      endDate: new Date('2024-01-08T00:00:00.000Z')
    };

    renderWithTheme(
      <UniversalFilter
        filters={{}}
        selectedFilters={{}}
        setSelectedFilters={jest.fn()}
        handleApplyFilter={jest.fn()}
        variant="outlined"
        id="events-filter"
        datePicker
        selectedDateRange={{
          startDate: new Date('2023-01-01T00:00:00.000Z'),
          endDate: new Date('2023-01-08T00:00:00.000Z')
        }}
        setSelectedDateRange={setSelectedDateRange}
        quickDateRanges={[{ label: 'Last week', getRange: () => lastWeekRange }]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

    fireEvent.change(screen.getByTestId('universal-filter-quick-range-select'), {
      target: { value: 'Last week' }
    });

    expect(setSelectedDateRange).toHaveBeenCalledWith(lastWeekRange);
  });

  it('clamps the end date to the new start date when the start date moves past it', () => {
    const setSelectedDateRange = jest.fn();

    renderWithTheme(
      <UniversalFilter
        filters={{}}
        selectedFilters={{}}
        setSelectedFilters={jest.fn()}
        handleApplyFilter={jest.fn()}
        variant="outlined"
        id="events-filter"
        datePicker
        selectedDateRange={{
          startDate: new Date('2024-01-01T00:00:00.000Z'),
          endDate: new Date('2024-01-08T00:00:00.000Z')
        }}
        setSelectedDateRange={setSelectedDateRange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

    fireEvent.change(screen.getByTestId('universal-filter-start-date'), {
      target: { value: '2024-01-15T00:00:00.000Z' }
    });

    expect(setSelectedDateRange).toHaveBeenCalledWith({
      startDate: new Date('2024-01-15T00:00:00.000Z'),
      endDate: new Date('2024-01-15T00:00:00.000Z')
    });
  });

  it('commits the displayed fallback option on Apply when showAllOption is false', () => {
    const setSelectedFilters = jest.fn();
    const handleApplyFilter = jest.fn();

    renderWithTheme(
      <UniversalFilter
        filters={{
          status: {
            name: 'Status',
            options: [
              { label: 'Enabled', value: 'enabled' },
              { label: 'Disabled', value: 'disabled' }
            ]
          },
          role: {
            name: 'Role',
            options: [
              { label: 'Admin', value: 'admin' },
              { label: 'Viewer', value: 'viewer' }
            ]
          }
        }}
        selectedFilters={{ status: 'All' }}
        setSelectedFilters={setSelectedFilters}
        handleApplyFilter={handleApplyFilter}
        showAllOption={false}
        variant="outlined"
        id="users-filter"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

    const statusSelect = screen.getByTestId('universal-filter-select-status') as HTMLSelectElement;
    const roleSelect = screen.getByTestId('universal-filter-select-role') as HTMLSelectElement;

    expect(statusSelect.value).toBe('enabled');
    expect(roleSelect.value).toBe('admin');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(setSelectedFilters).toHaveBeenCalledWith({ status: 'enabled', role: 'admin' });
    expect(handleApplyFilter).toHaveBeenCalledWith({ status: 'enabled', role: 'admin' });
  });

  it('replaces a stale out-of-range filter value with the displayed fallback option on Apply', () => {
    const setSelectedFilters = jest.fn();
    const handleApplyFilter = jest.fn();

    renderWithTheme(
      <UniversalFilter
        filters={{
          kind: {
            name: 'Kind',
            options: [
              { label: 'Pod', value: 'Pod' },
              { label: 'Service', value: 'Service' }
            ]
          }
        }}
        selectedFilters={{ kind: 'DeletedCustomResource' }}
        setSelectedFilters={setSelectedFilters}
        handleApplyFilter={handleApplyFilter}
        variant="outlined"
        id="resources-filter"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

    const kindSelect = screen.getByTestId('universal-filter-select-kind') as HTMLSelectElement;
    expect(kindSelect.value).toBe('Pod');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(setSelectedFilters).toHaveBeenCalledWith({ kind: 'Pod' });
    expect(handleApplyFilter).toHaveBeenCalledWith({ kind: 'Pod' });
  });

  it('omits an empty filter column on Apply when showAllOption is false and options are empty', () => {
    const setSelectedFilters = jest.fn();
    const handleApplyFilter = jest.fn();

    renderWithTheme(
      <UniversalFilter
        filters={{
          emptyCol: {
            name: 'Empty',
            options: []
          }
        }}
        selectedFilters={{ emptyCol: 'All' }}
        setSelectedFilters={setSelectedFilters}
        handleApplyFilter={handleApplyFilter}
        showAllOption={false}
        variant="outlined"
        id="empty-filter"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

    const emptySelect = screen.getByTestId('universal-filter-select-emptyCol') as HTMLSelectElement;
    expect(emptySelect.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(setSelectedFilters).toHaveBeenCalledWith({});
    expect(handleApplyFilter).toHaveBeenCalledWith({});
  });

  it('commits an explicit empty-string option when showAllOption is false', () => {
    const setSelectedFilters = jest.fn();
    const handleApplyFilter = jest.fn();

    renderWithTheme(
      <UniversalFilter
        filters={{
          status: {
            name: 'Status',
            options: [{ label: 'None', value: '' }]
          }
        }}
        selectedFilters={{}}
        setSelectedFilters={setSelectedFilters}
        handleApplyFilter={handleApplyFilter}
        showAllOption={false}
        variant="outlined"
        id="users-filter"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));

    const statusSelect = screen.getByTestId('universal-filter-select-status') as HTMLSelectElement;
    expect(statusSelect.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(setSelectedFilters).toHaveBeenCalledWith({ status: '' });
    expect(handleApplyFilter).toHaveBeenCalledWith({ status: '' });
  });

  it('preserves an explicit All option when the synthetic All option is hidden', () => {
    const setSelectedFilters = jest.fn();
    const handleApplyFilter = jest.fn();

    renderWithTheme(
      <UniversalFilter
        filters={{
          status: {
            name: 'Status',
            options: [
              { label: 'Enabled', value: 'enabled' },
              { label: 'All', value: 'All' }
            ]
          }
        }}
        selectedFilters={{ status: 'All' }}
        setSelectedFilters={setSelectedFilters}
        handleApplyFilter={handleApplyFilter}
        showAllOption={false}
        variant="outlined"
        id="users-filter"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    expect((screen.getByTestId('universal-filter-select-status') as HTMLSelectElement).value).toBe(
      'All'
    );
    expect(screen.getByTestId('filter-badge').getAttribute('data-content')).toBe('1');
    expect(screen.getByTestId('filter-badge').getAttribute('data-invisible')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(setSelectedFilters).toHaveBeenCalledWith({ status: 'All' });
    expect(handleApplyFilter).toHaveBeenCalledWith({ status: 'All' });
  });

  it('counts a configured empty-string option in the Filter badge after Apply', () => {
    const setSelectedFilters = jest.fn();
    const handleApplyFilter = jest.fn();
    const props = {
      filters: { status: { name: 'Status', options: [{ label: 'None', value: '' }] } },
      setSelectedFilters,
      handleApplyFilter,
      showAllOption: false as const,
      variant: 'outlined' as const,
      id: 'users-filter'
    };

    const { rerender } = renderWithTheme(<UniversalFilter {...props} selectedFilters={{}} />);

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(setSelectedFilters).toHaveBeenCalledWith({ status: '' });
    expect(handleApplyFilter).toHaveBeenCalledWith({ status: '' });

    rerender(
      <SistentThemeProvider>
        <UniversalFilter {...props} selectedFilters={{ status: '' }} />
      </SistentThemeProvider>
    );

    expect(screen.getByTestId('filter-badge').getAttribute('data-content')).toBe('1');
    expect(screen.getByTestId('filter-badge').getAttribute('data-invisible')).toBe('false');
  });

  it('does not count an unconfigured empty-string value or synthetic All in the Filter badge', () => {
    renderWithTheme(
      <UniversalFilter
        filters={{
          status: {
            name: 'Status',
            options: [{ label: 'Enabled', value: 'enabled' }]
          },
          role: {
            name: 'Role',
            options: [{ label: 'Admin', value: 'admin' }]
          }
        }}
        selectedFilters={{ status: '', role: 'All' }}
        setSelectedFilters={jest.fn()}
        handleApplyFilter={jest.fn()}
        variant="outlined"
        id="users-filter"
      />
    );

    expect(screen.getByTestId('filter-badge').getAttribute('data-content')).toBe('0');
    expect(screen.getByTestId('filter-badge').getAttribute('data-invisible')).toBe('true');
  });

  it('ignores retained unconfigured keys colliding with Object.prototype in the Filter badge', () => {
    const { rerender } = renderWithTheme(
      <UniversalFilter
        filters={{}}
        selectedFilters={{ constructor: '' }}
        setSelectedFilters={jest.fn()}
        handleApplyFilter={jest.fn()}
        variant="outlined"
        id="users-filter"
      />
    );

    expect(screen.getByTestId('filter-badge').getAttribute('data-content')).toBe('0');
    expect(screen.getByTestId('filter-badge').getAttribute('data-invisible')).toBe('true');

    rerender(
      <SistentThemeProvider>
        <UniversalFilter
          filters={{}}
          selectedFilters={{ constructor: 'All' }}
          setSelectedFilters={jest.fn()}
          handleApplyFilter={jest.fn()}
          showAllOption={false}
          variant="outlined"
          id="users-filter"
        />
      </SistentThemeProvider>
    );

    expect(screen.getByTestId('filter-badge').getAttribute('data-content')).toBe('0');
    expect(screen.getByTestId('filter-badge').getAttribute('data-invisible')).toBe('true');
  });

  it('opens and applies filters when a JavaScript consumer passes null selectedFilters', () => {
    const setSelectedFilters = jest.fn();
    const handleApplyFilter = jest.fn();

    renderWithTheme(
      <UniversalFilter
        filters={{
          status: {
            name: 'Status',
            options: [{ label: 'Enabled', value: 'enabled' }]
          }
        }}
        selectedFilters={null as any}
        setSelectedFilters={setSelectedFilters}
        handleApplyFilter={handleApplyFilter}
        showAllOption={false}
        variant="outlined"
        id="users-filter"
      />
    );

    expect(screen.getByTestId('filter-badge').getAttribute('data-content')).toBe('0');
    expect(screen.getByTestId('filter-badge').getAttribute('data-invisible')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    expect((screen.getByTestId('universal-filter-select-status') as HTMLSelectElement).value).toBe(
      'enabled'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(setSelectedFilters).toHaveBeenCalledWith({ status: 'enabled' });
    expect(handleApplyFilter).toHaveBeenCalledWith({ status: 'enabled' });
  });
});
