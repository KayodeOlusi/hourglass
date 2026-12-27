import { randomUUID } from 'expo-crypto';

import { db, now, write } from '@/db';

// AI summaries of one occurrence, kept on the device until the server has made the note:
// recording → queued (transcript ready, waiting for a connection) → processing (an attempt: the
// server has it) → completed (note_id; the note arrives through sync). An attempt that fails
// (the server gives up, or it takes too long) leaves it waiting for the next one; after
// MAX_SUMMARY_ATTEMPTS it's failed, until the user tries again. The transcript stays here until the
// summary is done, so it can be sent again, and is cleared once it completes.
type LocalSummaryStatus = 'recording' | 'queued' | 'processing' | 'waiting' | 'completed' | 'failed';

const MAX_SUMMARY_ATTEMPTS = 3;
const MINUTE = 60 * 1000;
const RETRY_DELAYS_MS = [10 * MINUTE, 30 * MINUTE]; // after the first failed attempt, then the second

type LocalSummary = {
  id: string;
  event_id: string;
  occurrence_date: string;
  status: LocalSummaryStatus;
  note_id: string | null;
  error: string | null;
  attempts: number;
  next_attempt_at: string | null;
  started_at: string;
  ended_at: string | null;
  has_transcript: boolean;
  event_title: string;
};

const MAX_TRANSCRIPT = 390_000; // the server takes up to 400k characters

const COLUMNS = `summaries.id, summaries.event_id, summaries.occurrence_date, summaries.status, summaries.note_id,
  summaries.error, summaries.attempts, summaries.next_attempt_at, summaries.started_at, summaries.ended_at,
  length(trim(summaries.transcript)) > 0 AS has_transcript, events.title AS event_title`;

type Row = Omit<LocalSummary, 'has_transcript' | 'event_title'> & { has_transcript: number; event_title: string | null };
const fromRow = (row: Row): LocalSummary => ({ ...row, has_transcript: row.has_transcript === 1, event_title: row.event_title ?? '' });

function startSummary(id: string, eventId: string, occurrenceDate: string) {
  return write(async () => {
    const timestamp = now();
    await db.runAsync(
      `INSERT INTO summaries (id, event_id, occurrence_date, status, started_at, created_at, updated_at)
       VALUES (?, ?, ?, 'recording', ?, ?, ?)`,
      id,
      eventId,
      occurrenceDate,
      timestamp,
      timestamp,
      timestamp,
    );
  });
}

// Adds what was just heard. Stops growing at the server's limit.
function appendTranscript(id: string, text: string) {
  return write(async () => {
    await db.runAsync(
      `UPDATE summaries SET
         transcript = substr(CASE WHEN transcript = '' THEN ? ELSE transcript || ' ' || ? END, 1, ?),
         updated_at = ?
       WHERE id = ? AND status = 'recording'`,
      text,
      text,
      MAX_TRANSCRIPT,
      now(),
      id,
    );
  });
}

// Recording ended: queue it for the server, or drop it if nothing was heard. Resolves whether it was kept.
// Call inside write().
async function finish(id: string) {
  const row = await db.getFirstAsync<{ empty: number }>(
    "SELECT length(trim(transcript)) = 0 AS empty FROM summaries WHERE id = ? AND status = 'recording'",
    id,
  );
  if (!row) return false;
  if (row.empty) {
    await db.runAsync('DELETE FROM summaries WHERE id = ?', id);
    return false;
  }
  await db.runAsync(
    "UPDATE summaries SET status = 'queued', ended_at = ?, updated_at = ? WHERE id = ?",
    now(),
    now(),
    id,
  );
  return true;
}

function finishRecording(id: string) {
  return write(() => finish(id));
}

// Recordings left open when the app was closed mid-recording: keep what was heard.
function recoverRecordings(activeId: string | null) {
  return write(async () => {
    const rows = await db.getAllAsync<{ id: string }>(
      "SELECT id FROM summaries WHERE status = 'recording' AND id != ?",
      activeId ?? '',
    );
    for (const row of rows) await finish(row.id);
    return rows.length;
  });
}

// What to show for an occurrence (or all): everything except completed summaries whose note is here.
async function listSummaries({ eventId, occurrenceDate }: { eventId?: string; occurrenceDate?: string } = {}) {
  const where = ["NOT (summaries.status = 'completed' AND notes.id IS NOT NULL)"];
  const params: string[] = [];
  if (eventId) {
    where.push('summaries.event_id = ?');
    params.push(eventId);
  }
  if (occurrenceDate) {
    where.push('summaries.occurrence_date = ?');
    params.push(occurrenceDate);
  }
  const rows = await db.getAllAsync<Row>(
    `SELECT ${COLUMNS} FROM summaries
     LEFT JOIN notes ON notes.id = summaries.note_id LEFT JOIN events ON events.id = summaries.event_id
     WHERE ${where.join(' AND ')} ORDER BY summaries.started_at DESC`,
    params,
  );
  return rows.map(fromRow);
}

type SummaryRef = { id: string; event_id: string; occurrence_date: string; attempts: number; event_title: string };
const REF_COLUMNS = `summaries.id, summaries.event_id, summaries.occurrence_date, summaries.attempts,
  COALESCE(events.title, '') AS event_title`;

// Summaries to send now, with their transcripts, oldest first: new ones, and waiting ones whose next
// attempt is due.
function dueSummaries() {
  return db.getAllAsync<SummaryRef & { transcript: string }>(
    `SELECT ${REF_COLUMNS}, summaries.transcript FROM summaries LEFT JOIN events ON events.id = summaries.event_id
     WHERE summaries.status = 'queued' OR (summaries.status = 'waiting' AND summaries.next_attempt_at <= ?)
     ORDER BY summaries.started_at`,
    now(),
  );
}

// The attempts in progress, with when each began.
function processingSummaries() {
  return db.getAllAsync<SummaryRef & { attempt_started_at: string }>(
    `SELECT ${REF_COLUMNS}, COALESCE(summaries.attempt_started_at, summaries.updated_at) AS attempt_started_at
     FROM summaries LEFT JOIN events ON events.id = summaries.event_id WHERE summaries.status = 'processing'`,
  );
}

// Between attempts: the server may still finish one it was only slow on.
function waitingSummaries() {
  return db.getAllAsync<SummaryRef>(
    `SELECT ${REF_COLUMNS} FROM summaries LEFT JOIN events ON events.id = summaries.event_id WHERE summaries.status = 'waiting'`,
  );
}

// When the next waiting summary is due for its next attempt, or null.
async function nextSummaryAttemptAt() {
  const row = await db.getFirstAsync<{ at: string | null }>(
    "SELECT MIN(next_attempt_at) AS at FROM summaries WHERE status = 'waiting' AND next_attempt_at IS NOT NULL",
  );
  return row?.at ? new Date(row.at) : null;
}

// The server accepted it: an attempt begins.
function markAttemptStarted(id: string) {
  return write(async () => {
    const timestamp = now();
    await db.runAsync(
      `UPDATE summaries SET status = 'processing', attempts = attempts + 1, attempt_started_at = ?, error = NULL,
       next_attempt_at = NULL, updated_at = ? WHERE id = ?`,
      timestamp,
      timestamp,
      id,
    );
  });
}

type AttemptFailure = {
  // The server never took it (it was busy or over the daily limit), so this attempt is counted now.
  notStarted?: boolean;
  // The server failed it, and keeps it, so the next attempt needs a new id.
  newId?: boolean;
  delayMs?: number; // instead of the usual wait
};

// An attempt didn't produce notes: wait for the next one, or give up after the last. Resolves to the
// summary's id (new if `newId`), whether it's waiting or failed, and when the next attempt is due.
function markAttemptFailed(id: string, error: string, { notStarted, newId, delayMs }: AttemptFailure = {}) {
  return write(async () => {
    const row = await db.getFirstAsync<{ attempts: number }>('SELECT attempts FROM summaries WHERE id = ?', id);
    if (!row) return null;
    const attempts = row.attempts + (notStarted ? 1 : 0);
    const nextId = newId ? randomUUID() : id;
    const timestamp = now();
    if (attempts >= MAX_SUMMARY_ATTEMPTS) {
      await db.runAsync(
        `UPDATE summaries SET id = ?, status = 'failed', attempts = ?, error = ?, next_attempt_at = NULL, updated_at = ?
         WHERE id = ?`,
        nextId,
        attempts,
        error,
        timestamp,
        id,
      );
      return { id: nextId, status: 'failed' as const, attempts, nextAttemptAt: null };
    }
    const nextAttemptAt = new Date(Date.now() + (delayMs ?? RETRY_DELAYS_MS[Math.min(attempts, RETRY_DELAYS_MS.length) - 1]));
    await db.runAsync(
      `UPDATE summaries SET id = ?, status = 'waiting', attempts = ?, error = ?, next_attempt_at = ?, updated_at = ?
       WHERE id = ?`,
      nextId,
      attempts,
      error,
      nextAttemptAt.toISOString(),
      timestamp,
      id,
    );
    return { id: nextId, status: 'waiting' as const, attempts, nextAttemptAt };
  });
}

// Sending it can't work (e.g. the event isn't on that date any more): no more attempts.
function markFailed(id: string, error: string) {
  return write(async () => {
    await db.runAsync(
      "UPDATE summaries SET status = 'failed', error = ?, next_attempt_at = NULL, updated_at = ? WHERE id = ?",
      error,
      now(),
      id,
    );
  });
}

// The server wrote the note. Resolves true when it just completed.
function markCompleted(id: string, noteId: string | null) {
  return write(async () => {
    const { changes } = await db.runAsync(
      `UPDATE summaries SET status = 'completed', note_id = ?, transcript = '', error = NULL, next_attempt_at = NULL,
       updated_at = ? WHERE id = ? AND status != 'completed'`,
      noteId,
      now(),
      id,
    );
    return changes > 0;
  });
}

// The user tries a failed summary again with what was heard: a fresh set of attempts. (Its id was
// already replaced if the server failed it.)
function retrySummary(id: string) {
  return write(async () => {
    const { changes } = await db.runAsync(
      `UPDATE summaries SET status = 'queued', error = NULL, attempts = 0, next_attempt_at = NULL, updated_at = ?
       WHERE id = ? AND status = 'failed' AND length(trim(transcript)) > 0`,
      now(),
      id,
    );
    return changes > 0;
  });
}

function discardSummary(id: string) {
  return write(() => db.runAsync('DELETE FROM summaries WHERE id = ?', id).then(() => undefined));
}

// With the event gone, its summaries can't be made. Call inside write().
async function deleteSummariesForEvent(eventId: string) {
  await db.runAsync('DELETE FROM summaries WHERE event_id = ?', eventId);
}

export {
  startSummary,
  appendTranscript,
  finishRecording,
  recoverRecordings,
  listSummaries,
  dueSummaries,
  processingSummaries,
  waitingSummaries,
  nextSummaryAttemptAt,
  markAttemptStarted,
  markAttemptFailed,
  markFailed,
  markCompleted,
  retrySummary,
  discardSummary,
  deleteSummariesForEvent,
};
export { MAX_SUMMARY_ATTEMPTS };
export type { LocalSummary, LocalSummaryStatus, SummaryRef };
