import { fireEvent, render, screen } from '@testing-library/react';
import { TransferList } from '../custom/TransferModal/TransferList';
import { ListItemType, TRANSFER_COMPONET } from '../custom/TransferModal/TransferList/TransferList';
import { SistentThemeProvider } from '../theme';

const PROMETHEUS_LOGO = '/static/img/meshmodels/prometheus/color/prometheus-color.svg';
const GRAFANA_LOGO = 'data:image/svg+xml;charset=utf-8,%3Csvg%20id%3D%22grafana%22%2F%3E';

beforeAll(() => {
  window.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
});

const renderTransferList = (assignable: ListItemType[], assigned: ListItemType[]) =>
  render(
    <SistentThemeProvider>
      <TransferList
        name="Connections"
        assignableData={assignable}
        assignedData={() => {}}
        originalAssignedData={assigned}
        emptyStateIconLeft={<span />}
        emtyStateMessageLeft="No connections available"
        emptyStateIconRight={<span />}
        emtyStateMessageRight="No connections assigned"
        transferComponentType={TRANSFER_COMPONET.CHIP}
        assignablePage={() => {}}
        assignedPage={() => {}}
        originalLeftCount={assignable.length}
        originalRightCount={assigned.length}
        leftPermission
        rightPermission
      />
    </SistentThemeProvider>
  );

const getChipIcon = (label: string) => {
  const chip = screen.getByText(label).closest('.MuiChip-root') as HTMLElement;
  return chip.querySelector('.MuiChip-icon') as Element;
};

describe('TransferList', () => {
  it('kindLogo', () => {
    renderTransferList(
      [{ id: 1, name: 'prometheus-local', kind: 'prometheus', kindLogo: PROMETHEUS_LOGO }],
      [{ id: 2, name: 'grafana-local', kind: 'grafana', kindLogo: GRAFANA_LOGO }]
    );

    const available = getChipIcon('prometheus-local');
    expect(available.tagName).toBe('IMG');
    expect(available.getAttribute('src')).toBe(PROMETHEUS_LOGO);

    const assigned = getChipIcon('grafana-local');
    expect(assigned.tagName).toBe('IMG');
    expect(assigned.getAttribute('src')).toBe(GRAFANA_LOGO);
  });

  it('kindLogo=undefined', () => {
    renderTransferList([{ id: 1, name: 'kind-cluster', kind: 'kubernetes' }], []);

    expect(getChipIcon('kind-cluster').tagName.toLowerCase()).toBe('svg');
  });

  it('onError', () => {
    renderTransferList(
      [{ id: 1, name: 'prometheus-local', kind: 'prometheus', kindLogo: '/missing.svg' }],
      []
    );

    fireEvent.error(getChipIcon('prometheus-local'));

    expect(getChipIcon('prometheus-local').tagName.toLowerCase()).toBe('svg');
  });
});
