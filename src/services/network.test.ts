import { afterEach, describe, expect, it, vi } from 'vitest';
import { getNavigatorOnlineStatus, subscribeOnlineStatus } from './network';

describe('network service', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads navigator.onLine safely', () => {
    const spy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(getNavigatorOnlineStatus()).toBe(false);

    spy.mockReturnValue(true);
    expect(getNavigatorOnlineStatus()).toBe(true);
  });

  it('subscribes to window online/offline events and cleans up on unsubscribe', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeOnlineStatus(listener);

    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    expect(listener).toHaveBeenNthCalledWith(1, false);
    expect(listener).toHaveBeenNthCalledWith(2, true);

    unsubscribe();
    window.dispatchEvent(new Event('offline'));
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
