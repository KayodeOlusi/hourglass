import type { ApiResponse } from './api';

// The server's state of an AI summary request. COMPLETED: note_id is the ai_summary note it wrote
// (it reaches the app through sync). FAILED: error says why.
type SummaryStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

type Summary = {
  id: string;
  event_id: string;
  occurrence_date: string; // YYYY-MM-DD
  status: SummaryStatus;
  error: string | null;
  note_id: string | null;
  created_at: string;
  completed_at: string | null;
};

// The transcript is text made on the device (the server takes no audio). `id` is minted by the app,
// so a retry returns the existing request.
type CreateSummaryBody = { id: string; event_id: string; occurrence_date: string; transcript: string };

type SummaryResponse = ApiResponse<Summary>;

export type { SummaryStatus, Summary, CreateSummaryBody, SummaryResponse };
