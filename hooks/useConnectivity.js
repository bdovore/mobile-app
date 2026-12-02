import {useEffect, useState} from 'react';
import SettingsManager from '../api/SettingsManager';

// Connection state, updated when the network or the offline mode changes:
// { forceOffline, isConnected, lastSyncDate }
export function useConnectivity() {
  const [connectivity, setConnectivity] = useState(() =>
    SettingsManager.getConnectivity(),
  );

  useEffect(
    () =>
      SettingsManager.subscribeToConnectivity(next => {
        setConnectivity(current =>
          current.forceOffline === next.forceOffline &&
          current.isConnected === next.isConnected &&
          current.lastSyncDate === next.lastSyncDate
            ? current
            : next,
        );
      }),
    [],
  );

  return connectivity;
}

// "le 30/11 à 14:54" (with the year when it is not the current one)
export function formatSyncDate(isoDate, now = new Date()) {
  const date = new Date(isoDate);
  if (!isoDate || isNaN(date.getTime())) {
    return null;
  }
  const pad = n => String(n).padStart(2, '0');
  const day =
    pad(date.getDate()) +
    '/' +
    pad(date.getMonth() + 1) +
    (date.getFullYear() !== now.getFullYear() ? '/' + date.getFullYear() : '');
  // Non-breaking spaces: the date and the time always stay on the same line
  const nbsp = '\u00a0';
  const time = pad(date.getHours()) + ':' + pad(date.getMinutes());
  return ['le', day, 'à', time].join(nbsp);
}
