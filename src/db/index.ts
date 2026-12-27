import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

// The app's source of truth (offline-first): screens read and write here, and src/sync pushes
// changes to hourglass-server and pulls its copy back. Columns mirror the API's snake_case fields.
const db = openDatabaseSync('hourglass.db');

const MIGRATIONS = [
  `CREATE TABLE events (
     id TEXT PRIMARY KEY NOT NULL,
     title TEXT NOT NULL,
     description TEXT,
     event_link TEXT,
     link_platform TEXT,
     start_time TEXT NOT NULL,
     duration_minutes INTEGER NOT NULL,
     timezone TEXT NOT NULL,
     recurrence_rule TEXT,
     reminder_minutes INTEGER,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE TABLE notes (
     id TEXT PRIMARY KEY NOT NULL,
     event_id TEXT NOT NULL,
     occurrence_date TEXT NOT NULL,
     title TEXT,
     content TEXT NOT NULL DEFAULT '',
     source TEXT NOT NULL DEFAULT 'manual',
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE INDEX notes_by_occurrence ON notes (event_id, occurrence_date);
   CREATE INDEX notes_by_updated ON notes (updated_at DESC);
   -- One entry per record: its latest change and whether the server has it (see db/queue.ts). The push
   -- reads the record's current row, so no payload is kept; version goes up on every change so a push
   -- only marks synced the change it actually sent.
   CREATE TABLE sync_queue (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     table_name TEXT NOT NULL,
     record_id TEXT NOT NULL,
     action TEXT NOT NULL,
     version INTEGER NOT NULL DEFAULT 1,
     created_at TEXT NOT NULL,
     UNIQUE (table_name, record_id)
   );
   CREATE TABLE kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`,
  // Sync tracking: each change is pending → synced, or failed (with the error) and retried with backoff.
  `ALTER TABLE sync_queue ADD COLUMN status TEXT NOT NULL DEFAULT 'pending';
   ALTER TABLE sync_queue ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE sync_queue ADD COLUMN last_error TEXT;
   ALTER TABLE sync_queue ADD COLUMN last_attempt_at TEXT;
   ALTER TABLE sync_queue ADD COLUMN next_attempt_at TEXT;
   ALTER TABLE sync_queue ADD COLUMN synced_at TEXT;
   CREATE INDEX sync_queue_by_status ON sync_queue (status, next_attempt_at);`,
  // AI summaries (see db/summaries.ts): recorded and transcribed here, then sent to the server, which
  // writes the summary as a note that arrives through sync. Not part of sync_queue: they have their
  // own endpoint and lifecycle.
  `CREATE TABLE summaries (
     id TEXT PRIMARY KEY NOT NULL,
     event_id TEXT NOT NULL,
     occurrence_date TEXT NOT NULL,
     status TEXT NOT NULL,
     transcript TEXT NOT NULL DEFAULT '',
     note_id TEXT,
     error TEXT,
     attempts INTEGER NOT NULL DEFAULT 0,
     next_attempt_at TEXT,
     started_at TEXT NOT NULL,
     ended_at TEXT,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE INDEX summaries_by_occurrence ON summaries (event_id, occurrence_date);
   CREATE INDEX summaries_by_status ON summaries (status);`,
  // Summaries retry in attempts (see db/summaries.ts): 'waiting' between them, and when the current one
  // began, to give up on it after a while. Moves rows from the earlier scheme over.
  `ALTER TABLE summaries ADD COLUMN attempt_started_at TEXT;
   UPDATE summaries SET attempts = 1, attempt_started_at = updated_at WHERE status = 'processing';
   UPDATE summaries SET status = 'waiting' WHERE status = 'queued' AND next_attempt_at IS NOT NULL;`,
];

function migrate(database: SQLiteDatabase) {
  database.execSync('PRAGMA journal_mode = WAL;');
  const { user_version } = database.getFirstSync<{ user_version: number }>('PRAGMA user_version')!;
  MIGRATIONS.slice(user_version).forEach((sql, index) => {
    database.withTransactionSync(() => {
      database.execSync(sql);
      database.execSync(`PRAGMA user_version = ${user_version + index + 1}`);
    });
  });
}

migrate(db);

// Writes go through one queue so a sync merge and a user edit never interleave inside a transaction.
let writes: Promise<unknown> = Promise.resolve();

function write<T>(task: () => Promise<T>) {
  const run = writes.then(async () => {
    let result!: T;
    await db.withTransactionAsync(async () => {
      result = await task();
    });
    return result;
  });
  writes = run.catch(() => undefined);
  return run;
}

async function getKv<T>(key: string) {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row ? (JSON.parse(row.value) as T) : null;
}

async function setKv(key: string, value: unknown) {
  await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, JSON.stringify(value));
}

// Everything the signed-in user had on this device.
function wipe() {
  return write(() =>
    db.execAsync('DELETE FROM events; DELETE FROM notes; DELETE FROM summaries; DELETE FROM sync_queue; DELETE FROM kv;'),
  );
}

const now = () => new Date().toISOString();

export { db, write, getKv, setKv, wipe, now };
