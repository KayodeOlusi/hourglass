import { db, now } from '@/db';

type QueueTable = 'events' | 'notes' | 'settings';
type QueueAction = 'INSERT' | 'UPDATE' | 'DELETE';

// pending: waiting to be sent. synced: the server has this change (synced_at). failed: the last attempt
// failed (last_error, attempts); retried at next_attempt_at. Only pending and due failed entries are sent.
type QueueStatus = 'pending' | 'synced' | 'failed';

type QueueEntry = {
  id: number;
  table_name: QueueTable;
  record_id: string;
  action: QueueAction;
  version: number;
  status: QueueStatus;
  attempts: number;
  last_error: string | null;
  last_attempt_at: string | null;
  next_attempt_at: string | null;
  synced_at: string | null;
  created_at: string;
};

const MINUTE = 60 * 1000;
const KEEP_SYNCED_MS = 30 * 24 * 60 * MINUTE;

// Retry delay after a failure. Network/server trouble retries quickly (15s, 30s, 1m … up to 15m); a
// change the server refused (4xx) is retried slowly (5m, 10m … up to 24h) in case the cause clears,
// e.g. a note whose event hadn't synced yet.
function backoff(attempts: number, refused: boolean) {
  const [base, cap] = refused ? [5 * MINUTE, 24 * 60 * MINUTE] : [15 * 1000, 15 * MINUTE];
  return Math.min(base * 2 ** (attempts - 1), cap);
}

// Records a change, folded into the record's entry. An edit to an unsent insert stays an insert; a
// delete wins (deleting something the server never got is harmless); once synced, a new change starts
// a new round. The entry keeps its place in line, so an event is always sent before its notes.
// Call inside write().
async function enqueue(table: QueueTable, recordId: string, action: QueueAction) {
  const existing = await db.getFirstAsync<Pick<QueueEntry, 'action' | 'status'>>(
    'SELECT action, status FROM sync_queue WHERE table_name = ? AND record_id = ?',
    table,
    recordId,
  );
  if (!existing) {
    await db.runAsync(
      'INSERT INTO sync_queue (table_name, record_id, action, created_at) VALUES (?, ?, ?, ?)',
      table,
      recordId,
      action,
      now(),
    );
    return;
  }
  const next =
    action === 'DELETE' ? 'DELETE' : existing.status !== 'synced' && existing.action === 'INSERT' ? 'INSERT' : action;
  await db.runAsync(
    `UPDATE sync_queue SET action = ?, version = version + 1, status = 'pending', attempts = 0,
       last_error = NULL, next_attempt_at = NULL, synced_at = NULL
     WHERE table_name = ? AND record_id = ?`,
    next,
    table,
    recordId,
  );
}

// Everything not yet synced that is due now, in the order it was queued.
function dueEntries() {
  return db.getAllAsync<QueueEntry>(
    `SELECT * FROM sync_queue
     WHERE status != 'synced' AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
     ORDER BY id`,
    now(),
  );
}

// Marks the change synced, unless the record changed again while it was being sent (then it stays
// pending, and this resolves false). An insert that changed meanwhile becomes an update, since the server now has the record.
async function markSynced(entry: QueueEntry) {
  const { changes } = await db.runAsync(
    `UPDATE sync_queue SET status = 'synced', synced_at = ?, attempts = 0, last_error = NULL,
       last_attempt_at = ?, next_attempt_at = NULL
     WHERE id = ? AND version = ?`,
    now(),
    now(),
    entry.id,
    entry.version,
  );
  if (!changes && entry.action === 'INSERT') {
    await db.runAsync("UPDATE sync_queue SET action = 'UPDATE' WHERE id = ? AND action = 'INSERT'", entry.id);
  }
  return changes > 0;
}

async function markFailed(entry: QueueEntry, error: string, refused: boolean) {
  const attempts = entry.attempts + 1;
  await db.runAsync(
    `UPDATE sync_queue SET status = 'failed', attempts = ?, last_error = ?, last_attempt_at = ?, next_attempt_at = ?
     WHERE id = ? AND version = ?`,
    attempts,
    error,
    now(),
    new Date(Date.now() + backoff(attempts, refused)).toISOString(),
    entry.id,
    entry.version,
  );
}

// "Retry now": makes every failed change due immediately.
async function retryFailedNow() {
  await db.runAsync("UPDATE sync_queue SET next_attempt_at = NULL WHERE status = 'failed'");
}

// When the next failed change is due, or null if none are waiting.
async function nextRetryAt() {
  const row = await db.getFirstAsync<{ at: string | null }>(
    "SELECT MIN(next_attempt_at) AS at FROM sync_queue WHERE status = 'failed'",
  );
  return row?.at ? new Date(row.at) : null;
}

// Counts for the sync indicator, plus the failures with their errors.
async function queueSummary() {
  const [counts, failures] = await Promise.all([
    db.getAllAsync<{ status: QueueStatus; count: number }>('SELECT status, COUNT(*) AS count FROM sync_queue GROUP BY status'),
    db.getAllAsync<Pick<QueueEntry, 'table_name' | 'record_id' | 'action' | 'attempts' | 'last_error' | 'next_attempt_at'>>(
      "SELECT table_name, record_id, action, attempts, last_error, next_attempt_at FROM sync_queue WHERE status = 'failed' ORDER BY id",
    ),
  ]);
  const count = (status: QueueStatus) => counts.find((row) => row.status === status)?.count ?? 0;
  return { pending: count('pending'), failed: count('failed'), synced: count('synced'), failures };
}

// Synced entries are kept a while as a record of what went up, then cleared. Call inside write().
async function pruneSynced() {
  await db.runAsync(
    "DELETE FROM sync_queue WHERE status = 'synced' AND synced_at < ?",
    new Date(Date.now() - KEEP_SYNCED_MS).toISOString(),
  );
}

// SQL for a record's sync state, for local reads: LEFT JOIN this on the record's table.
const syncStatusSql = (table: QueueTable, alias: string) => ({
  join: `LEFT JOIN sync_queue q ON q.table_name = '${table}' AND q.record_id = ${alias}.id`,
  column: "CASE WHEN q.status IS NULL OR q.status = 'synced' THEN 'synced' ELSE q.status END AS sync_status",
});

export { enqueue, dueEntries, markSynced, markFailed, retryFailedNow, nextRetryAt, queueSummary, pruneSynced, syncStatusSql };
export type { QueueEntry, QueueTable, QueueStatus };
