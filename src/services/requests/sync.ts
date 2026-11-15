import Endpoints from '@/services/endpoints';
import HttpClient from '@/services/http';
import type { SyncBody, SyncResponse } from '@/services/types';

const SyncRequests = {
  sync: (body: SyncBody) => HttpClient.post<SyncResponse>(Endpoints.sync.sync, body),
};

export { SyncRequests };
