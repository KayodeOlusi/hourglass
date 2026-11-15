import { randomUUID } from 'expo-crypto';

import { db, now, write } from '@/db';
import { enqueue, syncStatusSql } from '@/db/queue';
import type { CreateNoteBody, Note, NoteSource, Synced, SyncStatus, UpdateNoteBody } from '@/services/types';

type NoteRow = {
  id: string;
  event_id: string;
  occurrence_date: string;
  title: string | null;
  content: string;
  source: NoteSource;
  created_at: string;
  updated_at: string;
};

type NoteRowWithEvent = NoteRow & { event_title: string | null; sync_status: SyncStatus };

const sync = syncStatusSql('notes', 'notes');
const SELECT = `SELECT notes.*, events.title AS event_title, ${sync.column}
  FROM notes LEFT JOIN events ON events.id = notes.event_id ${sync.join}`;

function countWords(content: string) {
  const text = content.trim();
  return text ? text.split(/\s+/).length : 0;
}

function toNote({ event_title, event_id, ...row }: NoteRowWithEvent): Synced<Note> {
  return { ...row, event: { id: event_id, title: event_title ?? '' }, word_count: countWords(row.content) };
}

const blankToNull = (value?: string | null) => (value?.trim() ? value.trim() : null);

// Newest first; filter by event and/or occurrence.
async function listNotes({ event_id, occurrence_date, limit }: { event_id?: string; occurrence_date?: string; limit: number }) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (event_id) {
    where.push('notes.event_id = ?');
    params.push(event_id);
  }
  if (occurrence_date) {
    where.push('notes.occurrence_date = ?');
    params.push(occurrence_date);
  }
  const rows = await db.getAllAsync<NoteRowWithEvent>(
    `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY notes.updated_at DESC LIMIT ?`,
    [...params, limit + 1],
  );
  return { notes: rows.slice(0, limit).map(toNote), hasMore: rows.length > limit };
}

async function getNote(id: string) {
  const row = await db.getFirstAsync<NoteRowWithEvent>(`${SELECT} WHERE notes.id = ?`, id);
  return row ? toNote(row) : null;
}

async function saveRow(row: NoteRow) {
  await db.runAsync(
    `INSERT OR REPLACE INTO notes (id, event_id, occurrence_date, title, content, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    row.id,
    row.event_id,
    row.occurrence_date,
    row.title,
    row.content,
    row.source,
    row.created_at,
    row.updated_at,
  );
}

function createNote(body: CreateNoteBody) {
  return write(async () => {
    const timestamp = now();
    const row: NoteRow = {
      id: body.id ?? randomUUID(),
      event_id: body.event_id,
      occurrence_date: body.occurrence_date,
      title: blankToNull(body.title),
      content: body.content ?? '',
      source: 'manual',
      created_at: timestamp,
      updated_at: timestamp,
    };
    await saveRow(row);
    await enqueue('notes', row.id, 'INSERT');
    return row.id;
  });
}

function updateNote(id: string, body: UpdateNoteBody) {
  return write(async () => {
    const current = await db.getFirstAsync<NoteRow>('SELECT * FROM notes WHERE id = ?', id);
    if (!current) return false;
    const row = { ...current, updated_at: now() };
    if (body.title !== undefined) row.title = blankToNull(body.title);
    if (body.content !== undefined) row.content = body.content;
    await saveRow(row);
    await enqueue('notes', id, 'UPDATE');
    return true;
  });
}

function deleteNote(id: string) {
  return write(async () => {
    await db.runAsync('DELETE FROM notes WHERE id = ?', id);
    await enqueue('notes', id, 'DELETE');
  });
}

// Removes a note deleted on the server. Call inside write().
async function purgeNote(id: string) {
  await db.runAsync('DELETE FROM notes WHERE id = ?', id);
}

async function getNoteRow(id: string) {
  return db.getFirstAsync<NoteRow>('SELECT * FROM notes WHERE id = ?', id);
}

function fromServer({ event, word_count, deleted_at, ...note }: Note): NoteRow {
  return { ...note, event_id: event.id };
}

export { listNotes, getNote, getNoteRow, createNote, updateNote, deleteNote, saveRow as saveNoteRow, purgeNote, fromServer as noteFromServer };
