import { isAxiosError } from 'axios';
import * as Network from 'expo-network';
import { AppState } from 'react-native';

import { db, getKv, setKv, wipe, write } from '@/db';
import { eventFromServer, eventServerBody, getEvent, purgeEvent, saveEventRow } from '@/db/events';
import { getNoteRow, noteFromServer, purgeNote, saveNoteRow } from '@/db/notes';
import { dueEntries, markFailed, markSynced, nextRetryAt, pruneSynced, retryFailedNow, type QueueEntry } from '@/db/queue';
import { getSettings, SETTINGS_KEY, settingsServerBody } from '@/db/settings';
import { nextSummaryAttemptAt } from '@/db/summaries';
import { SyncRequests } from '@/services/requests';
import type { Event, Note, SyncChange, SyncResponse, SyncResult, UserSettings } from '@/services/types';
import { useSession } from '@/store/session';
import { useSyncStore } from '@/store/sync';
import { refreshSummaries } from '@/summaries';

// Offline-first sync (context doc §7) over POST /api/sync. Local SQLite is the source of truth: every
// local change has a sync_queue entry that is pending until the server has it, then synced; a failed or
// rejected change is marked failed with its error and retried with backoff. Each request sends the due
// changes (in queue order, so an event goes before its notes) and gets back a result per change plus
// everything changed on the server since our cursor, deletes included. Records whose changes the server
// doesn't have yet keep their local copy.

const OWNER_KEY = 'owner_user_id';
const LAST_SYNCED_KEY = 'last_synced_at';
const CURSOR_KEY = 'sync_cursor';
const PERIODIC_SYNC_MS = 5 * 60 * 1000;
const MAX_CHANGES = 200; // the server's limit per request
const MAX_BATCH_CHARS = 1_000_000; // stays well under the server's 5 MB body limit (notes can be long)
const MAX_ROUNDS = 50; // guards the loop; the next sync carries on
const SUMMARY_POLL_MS = 10 * 1000; // while the server is writing an AI summary (app open)
const NOTE_SETTLE_MS = 6000; // the server holds back rows from its last 5s, so the new note comes next sync

// Set during a background run: work stops once it passes (the OS gives only a short window).
let deadline: number | null = null;
const outOfTime = () => deadline !== null && Date.now() > deadline;

// The change to send for a queue entry, or null if there's nothing to send (the record is gone locally).
async function toChange(entry: QueueEntry): Promise<SyncChange | null> {
  const { table_name: table, record_id: id, action } = entry;
  if (action === 'DELETE') return table === 'settings' ? null : { table, action, id };
  if (table === 'settings') return { table, action: 'UPDATE', id, data: settingsServerBody(await getSettings()) };
  if (table === 'events') {
    const event = await getEvent(id);
    return event ? { table, action, id, data: eventServerBody(event) } : null;
  }
  const note = await getNoteRow(id);
  if (!note) return null;
  return {
    table,
    action,
    id,
    data: { event_id: note.event_id, occurrence_date: note.occurrence_date, title: note.title, content: note.content },
  };
}

// The next batch: due changes in order, up to the server's count limit and a size budget. A note waits
// while its event's creation hasn't reached the server and isn't in this batch.
async function nextBatch() {
  const unsyncedEventInserts = new Set(
    (
      await db.getAllAsync<{ record_id: string }>(
        "SELECT record_id FROM sync_queue WHERE table_name = 'events' AND action = 'INSERT' AND status != 'synced'",
      )
    ).map((row) => row.record_id),
  );
  const sending = new Set<string>();
  const entries: QueueEntry[] = [];
  const changes: SyncChange[] = [];
  const empty: QueueEntry[] = [];
  let size = 0;

  for (const entry of await dueEntries()) {
    if (changes.length >= MAX_CHANGES) break;
    const change = await toChange(entry);
    if (!change) {
      empty.push(entry);
      continue;
    }
    const eventId = change.table === 'notes' ? (change.data?.event_id as string | undefined) : undefined;
    if (eventId && unsyncedEventInserts.has(eventId) && !sending.has(eventId)) continue;
    const chars = JSON.stringify(change).length;
    if (changes.length && size + chars > MAX_BATCH_CHARS) break;
    size += chars;
    if (change.table === 'events') sending.add(change.id);
    entries.push(entry);
    changes.push(change);
  }
  return { entries, changes, empty };
}

// Applies the server's answer: marks each sent change, saves the server's copies, and merges the feed.
async function applyResponse(entries: QueueEntry[], data: SyncResponse['data']) {
  await write(async () => {
    for (let i = 0; i < entries.length; i++) await applyResult(entries[i], data.results[i]);

    // Records with changes the server doesn't have yet (pending or failed) keep their local copy.
    const queued = await db.getAllAsync<{ table_name: string; record_id: string }>(
      "SELECT table_name, record_id FROM sync_queue WHERE status != 'synced'",
    );
    const pending = new Set(queued.map((entry) => `${entry.table_name}/${entry.record_id}`));

    for (const event of data.events) {
      if (pending.has(`events/${event.id}`)) continue;
      if (event.deleted_at) await purgeEvent(event.id);
      else await saveEventRow(eventFromServer(event));
    }
    for (const note of data.notes) {
      if (pending.has(`notes/${note.id}`)) continue;
      if (note.deleted_at) await purgeNote(note.id);
      else await saveNoteRow(noteFromServer(note));
    }
    if (!pending.has('settings/me')) await setKv(SETTINGS_KEY, data.settings);
    await setKv(CURSOR_KEY, data.cursor);
    await pruneSynced();
  });
  await useSession.getState().setUser(data.user);
}

// Call inside write().
async function applyResult(entry: QueueEntry, result: SyncResult | undefined) {
  if (!result) return markFailed(entry, 'No result from the server', false);
  if (result.status === 'rejected') {
    return markFailed(entry, `${result.code ?? 400} ${result.error ?? 'Rejected'}`, true);
  }
  if (result.status !== 'applied' && result.status !== 'deleted') {
    // 'failed' (the server broke on this change), or a status this app doesn't know: retry it soon.
    return markFailed(entry, `${result.code ?? 500} ${result.error ?? 'Not applied'}`, false);
  }
  const latest = await markSynced(entry);
  if (entry.action === 'DELETE') return;
  if (result.status === 'deleted') {
    // Deleted on another device; the delete wins over this edit.
    if (entry.table_name === 'events') await purgeEvent(entry.record_id);
    else if (entry.table_name === 'notes') await purgeNote(entry.record_id);
    return;
  }
  // Keep the server's saved copy, unless the record changed again here while this was in flight.
  if (!latest || !result.record) return;
  if (entry.table_name === 'events') await saveEventRow(eventFromServer(result.record as Event));
  else if (entry.table_name === 'notes') await saveNoteRow(noteFromServer(result.record as Note));
  else await setKv(SETTINGS_KEY, result.record as UserSettings);
}

// Sends due changes and pulls server changes until both are done (or time runs out). Resolves true
// when it got through; false if offline, the session ended, or the server is failing.
async function exchange() {
  for (let round = 0; round < MAX_ROUNDS && !outOfTime(); round++) {
    const { entries, changes, empty } = await nextBatch();
    if (empty.length) await write(async () => void (await Promise.all(empty.map((entry) => markSynced(entry)))));
    const cursor = await getKv<string>(CURSOR_KEY);

    let data: SyncResponse['data'];
    try {
      ({ data } = await SyncRequests.sync({ cursor, changes }));
    } catch (error) {
      const status = isAxiosError(error) ? error.response?.status : undefined;
      if (!status || status === 401) return false; // offline, or the session is gone
      if (status === 400 && cursor) {
        // The server couldn't read our cursor: start the download over.
        await write(() => db.runAsync('DELETE FROM kv WHERE key = ?', CURSOR_KEY).then(() => undefined));
        continue;
      }
      const message = (isAxiosError(error) && (error.response?.data as { message?: string })?.message) || String(error);
      const refused = status < 500 && status !== 429;
      await write(async () => {
        for (const entry of entries) await markFailed(entry, `${status} ${message}`, refused);
      });
      return false;
    }

    await applyResponse(entries, data);
    useSyncStore.getState().changed('events', 'notes', 'settings', 'summaries');
    // Done once the server has nothing more and nothing new is due (edits made meanwhile are).
    if (!data.has_more && entries.length < MAX_CHANGES && !(await hasDueChanges())) return true;
  }
  return true;
}

async function hasDueChanges() {
  return (await nextBatch()).changes.length > 0;
}

async function isOnline() {
  const state = await Network.getNetworkStateAsync();
  return state.isConnected !== false && state.isInternetReachable !== false;
}

async function syncOnce() {
  if (useSession.getState().status !== 'signed-in') return;
  const online = await isOnline();
  useSyncStore.setState({ online });
  if (!online) return;

  useSyncStore.setState({ syncing: true });
  try {
    if (await exchange()) {
      const at = new Date().toISOString();
      await write(() => setKv(LAST_SYNCED_KEY, at));
      useSyncStore.setState({ lastSyncedAt: at });
      // AI summaries go up once their event has (it just did, if it was waiting).
      if (!outOfTime()) {
        const summaries = await refreshSummaries();
        if (summaries.completed) scheduleSync(NOTE_SETTLE_MS);
        else if (summaries.processing && active) scheduleSync(SUMMARY_POLL_MS);
      }
    }
  } catch (error) {
    console.warn('[sync] failed', error); // retried on the next trigger or timer
  } finally {
    useSyncStore.getState().changed('events', 'notes', 'settings', 'summaries');
    useSyncStore.setState({ syncing: false });
    scheduleRetry();
  }
}

// One sync at a time; a request made during a sync runs once more after it.
let running: Promise<void> | null = null;
let again = false;

function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await syncOnce();
    } while (again);
  })().finally(() => (running = null));
  return running;
}

// For the background task: syncs within `budgetMs`. stopSync() (the OS is about to suspend us) ends the run after the current request.
async function syncWithin(budgetMs: number) {
  deadline = Date.now() + budgetMs;
  try {
    await syncNow();
  } finally {
    deadline = null;
  }
}

function stopSync() {
  deadline = Date.now();
}

// Timers only run while the app is open and in the foreground.
let editTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let active = false;

// After local edits: sync once they settle (notes autosave writes every second while typing).
function scheduleSync(delayMs = 1500) {
  if (editTimer) clearTimeout(editTimer);
  editTimer = setTimeout(() => {
    editTimer = null;
    syncNow();
  }, delayMs);
}

// Wakes up when the next failed change (or queued AI summary) is due and retries it.
function scheduleRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  if (!active) return;
  Promise.all([nextRetryAt(), nextSummaryAttemptAt()]).then((times) => {
    const due = times.filter((time): time is Date => time !== null).map((time) => time.getTime());
    if (!due.length || !active) return;
    const at = new Date(Math.min(...due));
    const delay = Math.max(at.getTime() - Date.now(), 1000);
    retryTimer = setTimeout(() => syncNow(), delay);
  });
}

// "Retry now" for the sync indicator: sends every failed change straight away.
async function retryFailed() {
  await write(retryFailedNow);
  return syncNow();
}

// Runs while signed in. Full sync on start, on returning to the foreground, when the network comes back
// and every 5 minutes in the foreground; failed changes retry on their own backoff schedule. A different
// user signing in on this device starts from an empty local database.
function startSync(userId: string) {
  let stopped = false;
  let periodic: ReturnType<typeof setInterval> | null = null;

  const resume = () => {
    active = true;
    periodic ??= setInterval(() => syncNow(), PERIODIC_SYNC_MS);
    syncNow();
  };
  const pause = () => {
    active = false;
    if (periodic) clearInterval(periodic);
    if (retryTimer) clearTimeout(retryTimer);
    periodic = retryTimer = null;
  };

  (async () => {
    const owner = await getKv<string>(OWNER_KEY);
    if (owner && owner !== userId) await wipe();
    if (owner !== userId) await write(() => setKv(OWNER_KEY, userId));
    useSyncStore.setState({ lastSyncedAt: await getKv<string>(LAST_SYNCED_KEY) });
    useSyncStore.getState().changed('events', 'notes', 'settings', 'summaries');
    if (!stopped && AppState.currentState !== 'background') resume();
  })();

  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') resume();
    else pause();
  });
  const network = Network.addNetworkStateListener((state) => {
    const online = state.isConnected !== false && state.isInternetReachable !== false;
    const wasOnline = useSyncStore.getState().online;
    useSyncStore.setState({ online });
    if (online && !wasOnline) syncNow();
  });

  return () => {
    stopped = true;
    pause();
    appState.remove();
    network.remove();
    if (editTimer) clearTimeout(editTimer);
    editTimer = null;
  };
}

// Signing out (or a dead session) clears this user's local data.
useSession.subscribe((state, prev) => {
  if (prev.status === 'signed-in' && state.status === 'signed-out') {
    wipe().then(() => useSyncStore.getState().changed('events', 'notes', 'settings'));
  }
});

export { startSync, syncNow, scheduleSync, retryFailed, syncWithin, stopSync };
