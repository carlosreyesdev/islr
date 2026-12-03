import { useEffect, useState } from 'react';
import { getNavigatorOnlineStatus, subscribeOnlineStatus } from '../services/network';

export interface UseOnlineStatusResult {
  isOnline: boolean;
}

export function useOnlineStatus(): UseOnlineStatusResult {
  const [isOnline, setIsOnline] = useState<boolean>(() => getNavigatorOnlineStatus());

  useEffect(() => {
    setIsOnline(getNavigatorOnlineStatus());
    return subscribeOnlineStatus(setIsOnline);
  }, []);

  return { isOnline };
}
