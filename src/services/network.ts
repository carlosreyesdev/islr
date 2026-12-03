/**
 * Returns the browser's current online status, defaulting to `true` when
 * `navigator` or `navigator.onLine` is unavailable.
 */
export function getNavigatorOnlineStatus(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') {
    return true;
  }
  return navigator.onLine;
}

/**
 * Subscribes to browser `online` and `offline` window events and returns a cleanup function.
 */
export function subscribeOnlineStatus(listener: (isOnline: boolean) => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleOnline = () => listener(true);
  const handleOffline = () => listener(false);

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}
