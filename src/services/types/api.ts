// Every hourglass-server response: { status, message, data? }. Extra top-level fields (like tokens)
// are added per endpoint.
type ApiResponse<T = null> = {
  status: boolean;
  message: string;
  data: T;
};

// A local record's sync state (app only): synced, waiting to go up, or last attempt failed.
type SyncStatus = 'synced' | 'pending' | 'failed';
type Synced<T> = T & { sync_status: SyncStatus };

export type { ApiResponse, SyncStatus, Synced };
