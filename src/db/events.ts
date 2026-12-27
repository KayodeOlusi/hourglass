import { randomUUID } from 'expo-crypto';

import { db, now, write } from '@/db';
import { enqueue, syncStatusSql } from '@/db/queue';
import { deleteSummariesForEvent } from '@/db/summaries';
import { detectPlatform } from '@/lib/links';
import { normalizeRule } from '@/lib/recurrence';
import type { CreateEventBody, Event, Synced, SyncStatus, UpdateEventBody } from '@/services/types';

type EventRow = Omit<Event, 'end_time' | 'is_recurring'>;

const sync = syncStatusSql('events', 'events');
const SELECT = `SELECT events.*, ${sync.column} FROM events ${sync.join}`;

function toEvent(row: EventRow, sync_status: SyncStatus): Synced<Event> {
  const end = new Date(new Date(row.start_time).getTime() + row.duration_minutes * 60 * 1000);
  return { ...row, end_time: end.toISOString(), is_recurring: row.recurrence_rule !== null, sync_status };
}

const fromRow = ({ sync_status, ...row }: EventRow & { sync_status: SyncStatus }) => toEvent(row, sync_status);

// Same clean-up the server applies, so the local copy matches what it will store.
const blankToNull = (value?: string | null) => (value?.trim() ? value.trim() : null);

function listEvents() {
  return db
    .getAllAsync<EventRow & { sync_status: SyncStatus }>(`${SELECT} ORDER BY events.start_time`)
    .then((rows) => rows.map(fromRow));
}

async function getEvent(id: string) {
  const row = await db.getFirstAsync<EventRow & { sync_status: SyncStatus }>(`${SELECT} WHERE events.id = ?`, id);
  return row ? fromRow(row) : null;
}

async function saveRow(row: EventRow) {
  await db.runAsync(
    `INSERT OR REPLACE INTO events (id, title, description, event_link, link_platform, start_time,
       duration_minutes, timezone, recurrence_rule, reminder_minutes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    row.id,
    row.title,
    row.description,
    row.event_link,
    row.link_platform,
    row.start_time,
    row.duration_minutes,
    row.timezone,
    row.recurrence_rule,
    row.reminder_minutes,
    row.created_at,
    row.updated_at,
  );
}

// `defaults` fills what the user left out (from their settings).
function createEvent(
  body: Omit<CreateEventBody, 'id'>,
  defaults: { timezone: string; duration_minutes: number; reminder_minutes: number },
) {
  return write(async () => {
    const timestamp = now();
    const row: EventRow = {
      id: randomUUID(),
      title: body.title.trim(),
      description: blankToNull(body.description),
      event_link: blankToNull(body.event_link),
      link_platform: detectPlatform(blankToNull(body.event_link)),
      start_time: new Date(body.start_time).toISOString(),
      duration_minutes: body.duration_minutes ?? defaults.duration_minutes,
      timezone: body.timezone ?? defaults.timezone,
      recurrence_rule: body.recurrence_rule ? normalizeRule(body.recurrence_rule) : null,
      reminder_minutes: body.reminder_minutes === undefined ? defaults.reminder_minutes : body.reminder_minutes,
      created_at: timestamp,
      updated_at: timestamp,
    };
    await saveRow(row);
    await enqueue('events', row.id, 'INSERT');
    return toEvent(row, 'pending');
  });
}

function updateEvent(id: string, body: UpdateEventBody) {
  return write(async () => {
    const current = await db.getFirstAsync<EventRow>('SELECT * FROM events WHERE id = ?', id);
    if (!current) return null;
    const row: EventRow = { ...current, updated_at: now() };
    if (body.title !== undefined) row.title = body.title.trim();
    if (body.description !== undefined) row.description = blankToNull(body.description);
    if (body.event_link !== undefined) {
      row.event_link = blankToNull(body.event_link);
      row.link_platform = detectPlatform(row.event_link);
    }
    if (body.start_time !== undefined) row.start_time = new Date(body.start_time).toISOString();
    if (body.duration_minutes !== undefined) row.duration_minutes = body.duration_minutes;
    if (body.timezone !== undefined) row.timezone = body.timezone;
    if (body.recurrence_rule !== undefined) row.recurrence_rule = body.recurrence_rule ? normalizeRule(body.recurrence_rule) : null;
    if (body.reminder_minutes !== undefined) row.reminder_minutes = body.reminder_minutes;
    await saveRow(row);
    await enqueue('events', id, 'UPDATE');
    return toEvent(row, 'pending');
  });
}

// Deletes the event and its notes, like the server does; their pending note changes are moot, and
// so are its summaries.
function deleteEvent(id: string) {
  return write(async () => {
    await db.runAsync(
      "DELETE FROM sync_queue WHERE table_name = 'notes' AND record_id IN (SELECT id FROM notes WHERE event_id = ?)",
      id,
    );
    await db.runAsync('DELETE FROM notes WHERE event_id = ?', id);
    await deleteSummariesForEvent(id);
    await db.runAsync('DELETE FROM events WHERE id = ?', id);
    await enqueue('events', id, 'DELETE');
  });
}

// Removes an event deleted on the server, with its notes and their pending changes. Call inside write().
async function purgeEvent(id: string) {
  await db.runAsync(
    "DELETE FROM sync_queue WHERE table_name = 'notes' AND record_id IN (SELECT id FROM notes WHERE event_id = ?)",
    id,
  );
  await db.runAsync('DELETE FROM notes WHERE event_id = ?', id);
  await deleteSummariesForEvent(id);
  await db.runAsync('DELETE FROM events WHERE id = ?', id);
}

// The fields the server accepts on create/update, from a local row.
function toServerBody(event: Event) {
  return {
    title: event.title,
    description: event.description,
    event_link: event.event_link,
    start_time: event.start_time,
    duration_minutes: event.duration_minutes,
    timezone: event.timezone,
    recurrence_rule: event.recurrence_rule,
    reminder_minutes: event.reminder_minutes,
  };
}

function fromServer(event: Event): EventRow {
  const { end_time, is_recurring, deleted_at, ...row } = event;
  return { ...row, start_time: new Date(row.start_time).toISOString() };
}

export { listEvents, getEvent, createEvent, updateEvent, deleteEvent, saveRow as saveEventRow, purgeEvent, toServerBody as eventServerBody, fromServer as eventFromServer };
