import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryUsage } from '../custom/ResourceDetailFormatters/Formatter';
import { computeUsagePercentage, parseQuantity } from '../custom/ResourceDetailFormatters/utils';
import { SistentThemeProvider } from '../theme';

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => {} }));
jest.mock('rehype-raw', () => ({ __esModule: true, default: () => {} }));
jest.mock('../custom/ResponsiveDataTable', () => ({
  __esModule: true,
  default: () => null
}));
jest.mock('../custom/BBChart', () => ({
  BBChart: ({ options }: { options: { data: { columns: [string, number][] } } }) => {
    const [label, value] = options.data.columns[0];
    return <div data-testid={`gauge-${label}`}>{`${label}:${value}%`}</div>;
  }
}));

describe('parseQuantity', () => {
  it('parses binary, decimal, plain, and scientific Kubernetes quantities', () => {
    expect(parseQuantity('16Gi')).toBe(16 * 1024 ** 3);
    expect(parseQuantity('15360Mi')).toBe(15360 * 1024 ** 2);
    expect(parseQuantity('1000000Ki')).toBe(1_000_000 * 1024);
    expect(parseQuantity('921600000')).toBe(921_600_000);
    expect(parseQuantity('3800m')).toBeCloseTo(3.8);
    expect(parseQuantity('500k')).toBe(500_000);
    expect(parseQuantity('1e6')).toBe(1_000_000);
    expect(parseQuantity(4)).toBe(4);
  });

  it('returns null for missing or invalid quantities', () => {
    expect(parseQuantity(undefined)).toBeNull();
    expect(parseQuantity(null)).toBeNull();
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('not-a-quantity')).toBeNull();
    expect(parseQuantity('1e6Ki')).toBeNull();
    expect(parseQuantity('-5Gi')).toBeNull();
  });
});

describe('computeUsagePercentage', () => {
  it('returns null when values are missing, zero-capacity, or yield negative usage', () => {
    expect(computeUsagePercentage(undefined, '10Gi')).toBeNull();
    expect(computeUsagePercentage('10Gi', undefined)).toBeNull();
    expect(computeUsagePercentage('0', '0')).toBeNull();
    expect(computeUsagePercentage('10Gi', '12Gi')).toBeNull();
  });
});

describe('MemoryUsage', () => {
  it('computes accurate percentages across mixed binary and decimal suffixes', () => {
    render(
      <SistentThemeProvider>
        <MemoryUsage
          capacity={{ cpu: '4', memory: '16Gi', 'ephemeral-storage': '100Gi' }}
          allocatable={{ cpu: '3800m', memory: '15360Mi', 'ephemeral-storage': '90Gi' }}
        />
      </SistentThemeProvider>
    );

    expect(screen.getByTestId('gauge-CPU').textContent).toBe('CPU:5%');
    expect(screen.getByTestId('gauge-Memory').textContent).toBe('Memory:6.25%');
    expect(screen.getByTestId('gauge-Disk').textContent).toBe('Disk:10%');
  });

  it('handles GKE plain-byte ephemeral-storage alongside Ki capacity', () => {
    render(
      <SistentThemeProvider>
        <MemoryUsage
          capacity={{ cpu: '4', memory: '16Gi', 'ephemeral-storage': '1000000Ki' }}
          allocatable={{ cpu: '4', memory: '16Gi', 'ephemeral-storage': '921600000' }}
        />
      </SistentThemeProvider>
    );

    expect(screen.getByTestId('gauge-Disk').textContent).toBe('Disk:10%');
  });

  it('omits missing gauges instead of throwing or rendering negative values', () => {
    render(
      <SistentThemeProvider>
        <MemoryUsage
          capacity={{ cpu: '4', memory: '16Gi' }}
          allocatable={{ cpu: '4', memory: '12Gi' }}
        />
      </SistentThemeProvider>
    );

    expect(screen.getByTestId('gauge-CPU').textContent).toBe('CPU:0%');
    expect(screen.getByTestId('gauge-Memory').textContent).toBe('Memory:25%');
    expect(screen.queryByTestId('gauge-Disk')).toBeNull();
  });

  it('keeps a 0% gauge when sub-unit allocatable equals integer capacity', () => {
    render(
      <SistentThemeProvider>
        <MemoryUsage
          capacity={{ cpu: '15', memory: '16Gi', 'ephemeral-storage': '100Gi' }}
          allocatable={{ cpu: '15000000000n', memory: '16Gi', 'ephemeral-storage': '100Gi' }}
        />
      </SistentThemeProvider>
    );

    expect(screen.getByTestId('gauge-CPU').textContent).toBe('CPU:0%');
  });
});
