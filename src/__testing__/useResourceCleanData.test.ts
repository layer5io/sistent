/* eslint-disable @typescript-eslint/no-explicit-any */
import { useResourceCleanData } from '../custom/ResourceDetailFormatters/useResourceCleanData';

// useResourceCleanData holds no React state, so its functions can be called
// without rendering a component.
const { getResourceCleanData } = useResourceCleanData();

const cleanDataFor = (spec: Record<string, unknown>) =>
  getResourceCleanData({
    resource: { spec: { attribute: JSON.stringify(spec) } } as any
  });

describe('getResourceCleanData nodeSelector', () => {
  it('reads the node selector of a Pod from spec.nodeSelector', () => {
    const data = cleanDataFor({ nodeSelector: { disktype: 'ssd' } });

    expect(data.nodeSelector).toEqual(['disktype=ssd']);
  });

  it('reads the node selector of a workload from its pod template', () => {
    const data = cleanDataFor({
      template: { spec: { nodeSelector: { disktype: 'ssd', zone: 'a' } } }
    });

    expect(data.nodeSelector).toEqual(['disktype=ssd', 'zone=a']);
  });

  it('prefers spec.nodeSelector over the pod template', () => {
    const data = cleanDataFor({
      nodeSelector: { disktype: 'ssd' },
      template: { spec: { nodeSelector: { zone: 'a' } } }
    });

    expect(data.nodeSelector).toEqual(['disktype=ssd']);
  });

  it('returns an empty list when no node selector is set', () => {
    expect(cleanDataFor({}).nodeSelector).toEqual([]);
  });
});
