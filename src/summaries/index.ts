import { isAxiosError } from 'axios';
import { AppState } from 'react-native';

import { db } from '@/db';
import {
  dueSummaries,
  markAttemptFailed,
  markAttemptStarted,
  markCompleted,
  markFailed,
  processingSummaries,
  recoverRecordings,
  waitingSummaries,
  type SummaryRef,
} from '@/db/summaries';
import { formatTime } from '@/lib/format';
import { cancelNotice, notifyAt, notifyNow } from '@/reminders';
import { SummaryRequests } from '@/services/requests';
import { useRecorder } from '@/store/recorder';
import { useSyncStore } from '@/store/sync';

// Sends finished recordings to POST /api/summaries and follows them until the server has written the
// note, which then arrives through sync. Run by sync after each successful exchange, so it only goes
// out once the summary's event is on the server.
//
// Each summary gets MAX_SUMMARY_ATTEMPTS attempts. An attempt fails when the server gives up on it
// (after its own quick retries), or hasn't finished it within ATTEMPT_WINDOW_MS. Then the summary
// waits, without a spinner, and a notification marks the next attempt. After the last attempt it's
// left for the user to try again.

const MINUTE = 60 * 1000;
const ATTEMPT_WINDOW_MS = 5 * MINUTE; // the server's own retries take about 2 minutes
const RATE_LIMITED_MS = 60 * MINUTE; // the server allows 20 summaries a day

function errorInfo(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  const message = (isAxiosError(error) && (error.response?.data as { message?: string })?.message) || String(error);
  return { status, message };
}

const noticeData = (summary: SummaryRef) => ({ kind: 'summary', eventId: summary.event_id, date: summary.occurrence_date });
const quoted = (summary: SummaryRef) => (summary.event_title ? `"${summary.event_title}"` : 'your event');

// An attempt didn't work: the next one gets a notification, and after the last the user hears it
// stopped (unless they're looking at the app).
async function attemptFailed(summary: SummaryRef, error: string, options: Parameters<typeof markAttemptFailed>[2] = {}) {
  const result = await markAttemptFailed(summary.id, error, options);
  if (!result) return;
  if (result.status === 'waiting') {
    await notifyAt(
      result.id,
      result.nextAttemptAt,
      'Trying your AI notes again',
      `Hourglass is having another go at the notes for ${quoted(summary)}.`,
      noticeData(summary),
    ).catch(() => undefined);
    console.warn(`[ai] summary attempt ${result.attempts} failed (${error}); next at ${formatTime(result.nextAttemptAt)}`);
    return;
  }
  console.warn(`[ai] summary failed after ${result.attempts} attempts (${error})`);
  if (AppState.currentState !== 'active') {
    await notifyNow(
      "Couldn't write your AI notes",
      `Hourglass couldn't write the notes for ${quoted(summary)}. Open the event to try again.`,
      noticeData(summary),
    ).catch(() => undefined);
  }
}

async function completed(summary: SummaryRef, noteId: string | null) {
  if (!(await markCompleted(summary.id, noteId))) return false;
  await cancelNotice(summary.id);
  if (AppState.currentState !== 'active') {
    await notifyNow('Your AI notes are ready', `The notes for ${quoted(summary)} are in Hourglass.`, noticeData(summary)).catch(
      () => undefined,
    );
  }
  return true;
}

// Sends what's due and checks on what the server is working on. Resolves to whether any summary
// completed (its note can be pulled shortly) and whether any are still being worked on.
async function refreshSummaries() {
  // Recordings the app was closed in the middle of.
  if (await recoverRecordings(useRecorder.getState().summaryId)) useSyncStore.getState().changed('summaries');

  const unsyncedEvents = new Set(
    (
      await db.getAllAsync<{ record_id: string }>(
        "SELECT record_id FROM sync_queue WHERE table_name = 'events' AND action = 'INSERT' AND status != 'synced'",
      )
    ).map((row) => row.record_id),
  );

  let touched = false;
  let anyCompleted = false;

  // Start attempts: new summaries, and waiting ones that are due.
  for (const summary of await dueSummaries()) {
    if (unsyncedEvents.has(summary.event_id)) continue; // the server doesn't have the event yet
    try {
      // The same id again just picks up the server's copy, if it has one.
      const { data } = await SummaryRequests.create({
        id: summary.id,
        event_id: summary.event_id,
        occurrence_date: summary.occurrence_date,
        transcript: summary.transcript,
      });
      await markAttemptStarted(summary.id);
      await cancelNotice(summary.id);
      if (data.status === 'COMPLETED' && (await completed(summary, data.note_id))) anyCompleted = true;
    } catch (error) {
      const { status, message } = errorInfo(error);
      if (!status || status === 401) break; // offline, or the session is gone: next sync
      if (status === 429) await attemptFailed(summary, message, { notStarted: true, delayMs: RATE_LIMITED_MS });
      else if (status >= 500) await attemptFailed(summary, message, { notStarted: true });
      // 400, 404 (event deleted), 409, 422 (the event isn't on that date): sending again won't help.
      else await markFailed(summary.id, message);
    }
    touched = true;
  }

  // Follow the attempts in progress.
  for (const summary of await processingSummaries()) {
    try {
      const { data } = await SummaryRequests.get(summary.id);
      if (data.status === 'COMPLETED') {
        if (await completed(summary, data.note_id)) anyCompleted = true;
      } else if (data.status === 'FAILED') {
        await attemptFailed(summary, data.error ?? "The summary couldn't be created", { newId: true });
      } else if (Date.now() - Date.parse(summary.attempt_started_at) > ATTEMPT_WINDOW_MS) {
        await attemptFailed(summary, 'It took longer than expected');
      } else {
        continue;
      }
      touched = true;
    } catch (error) {
      const { status } = errorInfo(error);
      if (!status || status === 401) break;
      if (status === 404) {
        await attemptFailed(summary, "The server didn't have them");
        touched = true;
      }
    }
  }

  // Between attempts, the server may still finish one it was slow on.
  for (const summary of await waitingSummaries()) {
    try {
      const { data } = await SummaryRequests.get(summary.id);
      if (data.status === 'COMPLETED' && (await completed(summary, data.note_id))) {
        anyCompleted = true;
        touched = true;
      }
    } catch (error) {
      const { status } = errorInfo(error);
      if (!status || status === 401) break;
      // 404: the server failed it and the next attempt has a new id.
    }
  }

  if (touched) useSyncStore.getState().changed('summaries');
  const stillProcessing = (await processingSummaries()).length > 0;
  return { completed: anyCompleted, processing: stillProcessing };
}

export { refreshSummaries };
