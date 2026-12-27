import { create } from 'zustand';

// The AI summary recording in progress, if any (one at a time). See src/summaries/recorder.ts.
// paused: another app took the mic; it carries on when the user is back (src/summaries/recorder.ts).
type RecorderStatus = 'idle' | 'starting' | 'listening' | 'paused' | 'stopping';

type RecorderState = {
  status: RecorderStatus;
  summaryId: string | null;
  eventId: string | null;
  eventTitle: string | null;
  occurrenceDate: string | null;
  startedAt: number | null;
  words: number; // heard so far, for the indicator
};

const IDLE: RecorderState = {
  status: 'idle',
  summaryId: null,
  eventId: null,
  eventTitle: null,
  occurrenceDate: null,
  startedAt: null,
  words: 0,
};

const useRecorder = create<RecorderState>(() => ({ ...IDLE }));

export { useRecorder, IDLE as IDLE_RECORDER };
export type { RecorderStatus, RecorderState };
