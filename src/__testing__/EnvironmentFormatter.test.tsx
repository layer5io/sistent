import { render } from '@testing-library/react';
import React from 'react';
import { EnvironmentFormatter } from '../custom/ResourceDetailFormatters/Formatter';
import { SistentThemeProvider } from '../theme';

// Formatter.tsx also imports ResponsiveDataTable, whose datatable dependency is ESM-only and
// cannot be loaded by jest. The environment variables do not use it, so it is stubbed.
jest.mock('../custom/ResponsiveDataTable', () => ({
  __esModule: true,
  default: () => null
}));

type EnvData = React.ComponentProps<typeof EnvironmentFormatter>['data'];

const renderedText = (data: EnvData) => {
  const { container } = render(
    <SistentThemeProvider initialMode="light">
      <EnvironmentFormatter data={data} />
    </SistentThemeProvider>
  );
  return container.textContent;
};

describe('EnvironmentFormatter', () => {
  it('shows a plain value', () => {
    expect(renderedText([{ name: 'MODE', value: 'prod' }])).toContain('MODE:prod');
  });

  it('shows a fieldRef with its API version and field path', () => {
    const text = renderedText([
      {
        name: 'POD_NAME',
        valueFrom: { fieldRef: { apiVersion: 'v1', fieldPath: 'metadata.name' } }
      }
    ]);

    expect(text).toContain('POD_NAME:fieldRef(v1: metadata.name)');
  });

  it('shows the name and key of a secretKeyRef', () => {
    const text = renderedText([
      {
        name: 'DB_PASSWORD',
        valueFrom: { secretKeyRef: { name: 'db-secret', key: 'password' } }
      }
    ]);

    expect(text).toContain('DB_PASSWORD:secretKeyRef(db-secret: password)');
    expect(text).not.toContain('undefined');
  });

  it('shows the name and key of a configMapKeyRef', () => {
    const text = renderedText([
      {
        name: 'LOG_LEVEL',
        valueFrom: { configMapKeyRef: { name: 'app-config', key: 'level', optional: true } }
      }
    ]);

    expect(text).toContain('LOG_LEVEL:configMapKeyRef(app-config: level)');
    expect(text).not.toContain('undefined');
  });

  it('shows the container and resource of a resourceFieldRef', () => {
    const text = renderedText([
      {
        name: 'CPU_LIMIT',
        valueFrom: { resourceFieldRef: { containerName: 'app', resource: 'limits.cpu' } }
      }
    ]);

    expect(text).toContain('CPU_LIMIT:resourceFieldRef(app: limits.cpu)');
  });

  it('leaves out a missing container name of a resourceFieldRef', () => {
    const text = renderedText([
      { name: 'MEM_LIMIT', valueFrom: { resourceFieldRef: { resource: 'limits.memory' } } }
    ]);

    expect(text).toContain('MEM_LIMIT:resourceFieldRef(limits.memory)');
    expect(text).not.toContain('undefined');
  });

  it('skips a source that is null and shows the one that is set', () => {
    const text = renderedText([
      {
        name: 'DB_PASSWORD',
        valueFrom: { fieldRef: null, secretKeyRef: { name: 'db-secret', key: 'password' } }
      }
    ]);

    expect(text).toContain('DB_PASSWORD:secretKeyRef(db-secret: password)');
    expect(text).not.toContain('fieldRef');
  });

  it('still lists the variable when valueFrom is empty', () => {
    const text = renderedText([
      { name: 'EMPTY_SOURCE', valueFrom: {} },
      { name: 'AFTER', value: '1' }
    ]);

    expect(text).toContain('EMPTY_SOURCE:');
    expect(text).toContain('AFTER:1');
  });

  it('falls back to the plain value when valueFrom names no source', () => {
    expect(renderedText([{ name: 'MODE', value: 'prod', valueFrom: {} }])).toContain('MODE:prod');
  });

  it('shows a source of another kind by its name', () => {
    const text = renderedText([
      { name: 'TOKEN', valueFrom: { fileKeyRef: { key: 'token' } } },
      { name: 'ODD', valueFrom: { toString: { name: 'x' } } }
    ]);

    expect(text).toContain('TOKEN:fileKeyRef');
    expect(text).toContain('ODD:toString');
    expect(text).not.toContain('undefined');
  });

  it('accepts a source typed as a named interface', () => {
    interface FieldRef {
      apiVersion: string;
      fieldPath: string;
    }
    const fieldRef: FieldRef = { apiVersion: 'v1', fieldPath: 'metadata.namespace' };

    expect(renderedText([{ name: 'NS', valueFrom: { fieldRef } }])).toContain(
      'NS:fieldRef(v1: metadata.namespace)'
    );
  });
});
