jest.mock('../custom/ResponsiveDataTable', () => ({
  __esModule: true,
  default: () => null
}));

jest.mock('../custom/BBChart', () => ({
  __esModule: true,
  BBChart: () => null
}));

import { render, renderHook, screen } from '@testing-library/react';
import { StatusFormatter } from '../custom/ResourceDetailFormatters/Formatter';
import { useResourceCleanData } from '../custom/ResourceDetailFormatters/useResourceCleanData';
import { createCustomTheme, SistentThemeProvider } from '../theme';

const resourceWithStatus = (status: Record<string, unknown>) => ({
  kind: 'Node',
  metadata: { creationTimestamp: '2027-01-01T00:00:00Z', labels: [], annotations: [] },
  status: { attribute: JSON.stringify(status) },
  spec: { attribute: JSON.stringify({}) }
});

describe('useResourceCleanData status and conditions', () => {
  it('uses the Ready condition status for a Node without a phase', () => {
    const { result } = renderHook(() => useResourceCleanData());
    expect(result.current.getStatus({ conditions: [{ type: 'Ready', status: 'True' }] })).toBe(
      'Ready'
    );
    expect(result.current.getStatus({ conditions: [{ type: 'Ready', status: 'False' }] })).toBe(
      'NotReady'
    );
    expect(result.current.getStatus({ conditions: [{ type: 'Ready', status: 'Unknown' }] })).toBe(
      'Unknown'
    );
  });

  it('returns false without a Ready condition and keeps phase first', () => {
    const { result } = renderHook(() => useResourceCleanData());
    expect(
      result.current.getStatus({ conditions: [{ type: 'MemoryPressure', status: 'False' }] })
    ).toBe(false);
    expect(
      result.current.getStatus({
        phase: 'Running',
        conditions: [{ type: 'Ready', status: 'False' }]
      })
    ).toBe('Running');
  });

  it('lists conditions as Type: Status pairs', () => {
    const { result } = renderHook(() => useResourceCleanData());
    const clean = result.current.getResourceCleanData({
      resource: resourceWithStatus({
        conditions: [
          { type: 'MemoryPressure', status: 'False' },
          { type: 'DiskPressure', status: 'True' }
        ]
      }) as never,
      activeLabels: [],
      dispatchMsgToEditor: jest.fn(),
      router: {} as never
    });
    expect(clean.status).toBe(false);
    expect(clean.conditions).toEqual({ MemoryPressure: 'False', DiskPressure: 'True' });
  });

  it('shows NotReady when the Ready condition is False and returns no conditions when missing', () => {
    const { result } = renderHook(() => useResourceCleanData());
    const clean = result.current.getResourceCleanData({
      resource: resourceWithStatus({
        conditions: [{ type: 'Ready', status: 'False' }]
      }) as never,
      activeLabels: [],
      dispatchMsgToEditor: jest.fn(),
      router: {} as never
    });
    expect(clean.status).toBe('NotReady');
    expect(clean.conditions).toEqual({ Ready: 'False' });

    const bare = result.current.getResourceCleanData({
      resource: resourceWithStatus({}) as never,
      activeLabels: [],
      dispatchMsgToEditor: jest.fn(),
      router: {} as never
    });
    expect(bare.conditions).toEqual({});
  });

  it('renders object status chips with the condition type and status', () => {
    const { result } = renderHook(() => useResourceCleanData());
    const clean = result.current.getResourceCleanData({
      resource: resourceWithStatus({
        conditions: [
          { type: 'MemoryPressure', status: 'False' },
          { type: 'DiskPressure', status: 'True' }
        ]
      }) as never,
      activeLabels: [],
      dispatchMsgToEditor: jest.fn(),
      router: {} as never
    });
    render(
      <SistentThemeProvider theme={createCustomTheme()}>
        <StatusFormatter status={clean.conditions as never} />
      </SistentThemeProvider>
    );
    expect(screen.getByText('MemoryPressure: False')).toBeTruthy();
    expect(screen.getByText('DiskPressure: True')).toBeTruthy();
  });
});
