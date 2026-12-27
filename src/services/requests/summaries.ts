import Endpoints from '@/services/endpoints';
import HttpClient from '@/services/http';
import type { CreateSummaryBody, SummaryResponse } from '@/services/types';

// Online only, and not part of /sync: the app keeps its own queue of summaries (db/summaries.ts).
const SummaryRequests = {
  create: (body: CreateSummaryBody) => HttpClient.post<SummaryResponse>(Endpoints.summaries.create, body),
  get: (id: string) => HttpClient.get<SummaryResponse>(Endpoints.summaries.get(id)),
};

export { SummaryRequests };
