import { useFocusEffect } from 'expo-router';
import { DependencyList, useCallback, useEffect, useState } from 'react';

import { queueSummary } from '@/db/queue';
import { retryFailed, syncNow } from '@/sync';
import { type Table, useSyncStore } from '@/store/sync';

// Reads from the local database and re-reads whenever one of `tables` changes (a local edit or a
// sync), when `deps` change, and when the screen comes back into focus (so time-based lists like
// "Up next" stay current). `loaded` is false only until the first read.
function useLiveQuery<T>(query: () => Promise<T>, deps: DependencyList, tables: Table[]) {
  const version = useSyncStore((state) => tables.map((table) => state.versions[table]).join(':'));
  const [focusTick, setFocusTick] = useState(0);
  const [result, setResult] = useState<{ data: T | null; loaded: boolean }>({ data: null, loaded: false });

  useEffect(() => {
    let active = true;
    query()
      .then((data) => active && setResult({ data, loaded: true }))
      .catch((error) => console.warn('[db] query failed', error));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version, focusTick]);

  useFocusEffect(useCallback(() => setFocusTick((tick) => tick + 1), []));

  return result;
}

// Sync state for banners and pull-to-refresh: how many changes are waiting or failed (with errors),
// refresh() syncs now, retryFailed() resends failed changes straight away.
function useSync() {
  const online = useSyncStore((state) => state.online);
  const syncing = useSyncStore((state) => state.syncing);
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt);
  const { data } = useLiveQuery(queueSummary, [], ['events', 'notes', 'settings']);
  return {
    online,
    syncing,
    lastSyncedAt,
    pending: data?.pending ?? 0,
    failed: data?.failed ?? 0,
    failures: data?.failures ?? [],
    refresh: () => syncNow(),
    retryFailed,
  };
}

export { useLiveQuery, useSync };
