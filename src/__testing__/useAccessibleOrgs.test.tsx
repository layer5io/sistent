import { Key } from '@meshery/schemas/permissions';
import { act, renderHook } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import type { PermissionKeySpec } from '../custom/PermissionProvider';
import { useAccessibleOrgs, type TriggerGetKeys } from '../hooks/useAccessibleOrgs';

type UserKeys = { keys?: Array<{ id: string; function: string }> };

const key = (id: string, fn: string): Key => ({ id, function: fn }) as Key;

const VIEW_DESIGNS = key('view-designs', 'View Designs');
const DELETE_DESIGNS = key('delete-designs', 'Delete Designs');

type Org = { id?: string; name: string };
const CURRENT: Org = { id: 'current', name: 'Current' };
const ORG_B: Org = { id: 'b', name: 'B' };
const ORG_C: Org = { id: 'c', name: 'C' };

/**
 * A `triggerGetKeys` whose calls stay pending until the test settles them,
 * so a test controls the order in which in-flight key checks land.
 */
const controlledTrigger = () => {
  const pending: Array<{
    orgId: string;
    resolve: (value: UserKeys) => void;
    reject: (reason: unknown) => void;
  }> = [];
  const trigger = jest.fn<ReturnType<TriggerGetKeys>, Parameters<TriggerGetKeys>>(({ orgId }) => {
    const promise = new Promise<UserKeys>((resolve, reject) => {
      pending.push({ orgId, resolve, reject });
    });
    return { unwrap: () => promise };
  });
  return { trigger, pending };
};

const grants = (...keys: Key[]): UserKeys => ({
  keys: keys.map((k) => ({ id: k.id as string, function: k.function as string }))
});

const renderAccessibleOrgs = (
  trigger: TriggerGetKeys,
  permissionKey: PermissionKeySpec | undefined,
  { reactStrictMode = false } = {}
) => {
  const initialOrgs = [CURRENT, ORG_B];
  const initialProps: { spec: PermissionKeySpec | undefined; allOrgs?: Org[] } = {
    spec: permissionKey
  };
  const onKeyChange = jest.fn();
  const hook = renderHook(
    ({ spec, allOrgs = initialOrgs }) => {
      const state = useAccessibleOrgs({
        allOrgs,
        currentOrgId: CURRENT.id,
        orgsLoaded: true,
        permissionKey: spec,
        triggerGetKeys: trigger
      });
      useLayoutEffect(() => {
        onKeyChange(state);
      }, [spec]);
      return state;
    },
    { initialProps, reactStrictMode }
  );
  return { ...hook, onKeyChange };
};

const ids = (orgs: Org[]) => orgs.map((org) => org.id);

describe('useAccessibleOrgs', () => {
  it('keeps loading until overlapping checks for the same key finish', async () => {
    const { trigger, pending } = controlledTrigger();
    const { result, rerender } = renderAccessibleOrgs(trigger, VIEW_DESIGNS);

    expect(result.current.isLoading).toBe(true);
    expect(result.current.isReady).toBe(false);
    expect(pending.map((call) => call.orgId)).toEqual(['b']);

    rerender({ spec: VIEW_DESIGNS, allOrgs: [CURRENT, ORG_B, ORG_C] });
    expect(trigger.mock.calls.map(([arg]) => arg.orgId)).toEqual(['b', 'c']);

    await act(async () => pending[0].resolve(grants(VIEW_DESIGNS)));

    expect(ids(result.current.accessibleOrgs)).toEqual(['b']);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isReady).toBe(false);

    await act(async () => pending[1].reject(new Error('403')));

    expect(ids(result.current.accessibleOrgs)).toEqual(['b']);
    expect(result.current.isReady).toBe(true);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.hasNoAccessibleOrgs).toBe(false);
  });

  it('drops a check for the previous key that resolves after the new key was checked', async () => {
    const { trigger, pending } = controlledTrigger();
    const { result, rerender } = renderAccessibleOrgs(trigger, VIEW_DESIGNS);

    // Org B grants only View Designs. The View Designs check is slow; the key
    // changes to Delete Designs before it answers.
    rerender({ spec: DELETE_DESIGNS });
    expect(pending.map((call) => call.orgId)).toEqual(['b', 'b']);

    await act(async () => pending[1].resolve(grants(VIEW_DESIGNS)));

    expect(ids(result.current.accessibleOrgs)).toEqual([]);
    expect(result.current.hasNoAccessibleOrgs).toBe(true);

    await act(async () => pending[0].resolve(grants(VIEW_DESIGNS)));

    expect(ids(result.current.accessibleOrgs)).toEqual([]);
    expect(result.current.isReady).toBe(true);
    expect(result.current.hasNoAccessibleOrgs).toBe(true);
  });

  it('keeps loading when the previous key check resolves before the new key check', async () => {
    const { trigger, pending } = controlledTrigger();
    const { result, rerender } = renderAccessibleOrgs(trigger, VIEW_DESIGNS);

    rerender({ spec: DELETE_DESIGNS });

    await act(async () => pending[0].resolve(grants(VIEW_DESIGNS)));

    expect(ids(result.current.accessibleOrgs)).toEqual([]);
    expect(result.current.isReady).toBe(false);
    expect(result.current.isLoading).toBe(true);

    await act(async () => pending[1].resolve(grants(DELETE_DESIGNS)));

    expect(ids(result.current.accessibleOrgs)).toEqual(['b']);
    expect(result.current.isReady).toBe(true);
    expect(result.current.isLoading).toBe(false);
  });

  it('resets immediately when a settled key changes and the pending key clears', async () => {
    const { trigger, pending } = controlledTrigger();
    const { result, rerender, onKeyChange } = renderAccessibleOrgs(trigger, VIEW_DESIGNS);

    await act(async () => pending[0].resolve(grants(VIEW_DESIGNS)));
    expect(ids(result.current.accessibleOrgs)).toEqual(['b']);
    expect(result.current.isReady).toBe(true);

    rerender({ spec: DELETE_DESIGNS });
    expect(onKeyChange).toHaveBeenLastCalledWith({
      accessibleOrgs: [],
      isReady: false,
      isLoading: true,
      hasNoAccessibleOrgs: false
    });
    expect(result.current.isLoading).toBe(true);

    rerender({ spec: undefined });
    expect(onKeyChange).toHaveBeenLastCalledWith({
      accessibleOrgs: [],
      isReady: false,
      isLoading: false,
      hasNoAccessibleOrgs: false
    });
    expect(result.current.isLoading).toBe(false);

    await act(async () => pending[1].resolve(grants(DELETE_DESIGNS)));

    expect(ids(result.current.accessibleOrgs)).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });

  it('ignores the obsolete check during StrictMode effect replay', async () => {
    const { trigger, pending } = controlledTrigger();
    const { result } = renderAccessibleOrgs(trigger, VIEW_DESIGNS, { reactStrictMode: true });
    expect(pending.map((call) => call.orgId)).toEqual(['b', 'b']);

    await act(async () => pending[0].resolve(grants(VIEW_DESIGNS)));

    expect(ids(result.current.accessibleOrgs)).toEqual([]);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isReady).toBe(false);
    expect(result.current.hasNoAccessibleOrgs).toBe(false);

    await act(async () => pending[1].resolve(grants()));

    expect(ids(result.current.accessibleOrgs)).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isReady).toBe(true);
    expect(result.current.hasNoAccessibleOrgs).toBe(true);
  });
});
