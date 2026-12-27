import type { ApiResponse } from './api';
import type { Event } from './event';
import type { Note } from './note';
import type { User, UserSettings } from './user';

type SyncTable = 'events' | 'notes' | 'settings';
type SyncAction = 'INSERT' | 'UPDATE' | 'DELETE';

// One local change. INSERT and UPDATE both carry the record's full data ("save this copy").
type SyncChange = { table: SyncTable; action: SyncAction; id: string; data?: Record<string, unknown> };

// At most 200 changes, applied in order (an event before its notes).
type SyncBody = { cursor: string | null; changes: SyncChange[] };

// One per change, in the same order. applied: the server has it (record = its saved copy). deleted:
// it was deleted elsewhere, and the delete wins. rejected: refused (code, error); retrying won't help
// until something changes. failed: the server broke on it (5xx code); send it again. The rest still apply.
type SyncResult = {
  table: SyncTable | null;
  id: string | null;
  status: 'applied' | 'deleted' | 'rejected' | 'failed';
  code?: number;
  error?: string;
  record?: Event | Note | UserSettings;
};

// Records changed since `cursor` (deleted ones have deleted_at set), plus settings and the profile.
// Call again with the new cursor while has_more.
type SyncResponse = ApiResponse<{
  results: SyncResult[];
  events: Event[];
  notes: Note[];
  settings: UserSettings;
  user: User;
  cursor: string;
  has_more: boolean;
}>;

export type { SyncTable, SyncAction, SyncChange, SyncBody, SyncResult, SyncResponse };
