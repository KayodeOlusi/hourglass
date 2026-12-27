import { create } from 'zustand';

type Table = 'events' | 'notes' | 'settings' | 'summaries';

type SyncState = {
  // Bumped whenever a local table changes, so live queries re-read it.
  versions: Record<Table, number>;
  online: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  changed: (...tables: Table[]) => void;
};

const useSyncStore = create<SyncState>((set) => ({
  versions: { events: 0, notes: 0, settings: 0, summaries: 0 },
  online: true,
  syncing: false,
  lastSyncedAt: null,
  changed: (...tables) =>
    set((state) => {
      const versions = { ...state.versions };
      for (const table of tables) versions[table] += 1;
      return { versions };
    }),
}));

export { useSyncStore };
export type { Table };
