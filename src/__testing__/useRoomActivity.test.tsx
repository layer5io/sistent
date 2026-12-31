import { act, renderHook } from '@testing-library/react';
import { useRoomActivity } from '../hooks/useRoomActivity';

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  readyState = FakeWebSocket.OPEN;
  close = jest.fn();
  send = jest.fn();
  addEventListener = jest.fn();

  constructor() {
    FakeWebSocket.instances.push(this);
  }
}

const getUserProfile = async () => ({ data: {} });
const getUserAccessToken = async () => ({ data: 'token' });

// Let the pending profile and token promises settle
const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

describe('useRoomActivity', () => {
  const originalWebSocket = global.WebSocket;

  beforeEach(() => {
    FakeWebSocket.instances = [];
    global.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    global.WebSocket = originalWebSocket;
    jest.restoreAllMocks();
  });

  it('closes the websocket on unmount', async () => {
    const { unmount } = renderHook(() =>
      useRoomActivity({
        providerUrl: 'https://cloud.example.com',
        getUserProfile,
        getUserAccessToken
      })
    );
    await flush();
    expect(FakeWebSocket.instances).toHaveLength(1);

    unmount();
    expect(FakeWebSocket.instances[0].close).toHaveBeenCalledTimes(1);
  });

  it('does not open a websocket when unmounted before the token arrives', async () => {
    let resolveToken: (value: { data: string }) => void = () => {};
    const getPendingToken = jest.fn(
      () => new Promise<{ data: string }>((resolve) => (resolveToken = resolve))
    );
    const { unmount } = renderHook(() =>
      useRoomActivity({
        providerUrl: 'https://cloud.example.com',
        getUserProfile,
        getUserAccessToken: getPendingToken
      })
    );
    await flush();
    expect(getPendingToken).toHaveBeenCalledTimes(1);

    unmount();
    resolveToken({ data: 'token' });
    await flush();
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it('closes the previous websocket when the provider changes', async () => {
    const { rerender } = renderHook(
      ({ providerUrl }) => useRoomActivity({ providerUrl, getUserProfile, getUserAccessToken }),
      { initialProps: { providerUrl: 'https://one.example.com' } }
    );
    await flush();

    rerender({ providerUrl: 'https://two.example.com' });
    await flush();
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(FakeWebSocket.instances[0].close).toHaveBeenCalledTimes(1);
    expect(FakeWebSocket.instances[1].close).not.toHaveBeenCalled();
  });
});
