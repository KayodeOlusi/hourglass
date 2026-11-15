import type { ApiResponse } from './api';

type NoteSource = 'manual' | 'ai_summary';

// A note belongs to one occurrence of an event: (event, occurrence_date).
type Note = {
  id: string;
  event: { id: string; title: string };
  occurrence_date: string; // YYYY-MM-DD
  title: string | null;
  content: string; // Markdown
  word_count: number;
  source: NoteSource;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null; // set on deleted records in the sync feed
};

type CreateNoteBody = {
  id?: string;
  event_id: string;
  occurrence_date: string;
  title?: string | null;
  content?: string;
};

type UpdateNoteBody = { title?: string | null; content?: string };

// Newest first. Pass next_cursor back as cursor for the next page; limit max 100.
type NotesQuery = { event_id?: string; occurrence_date?: string; cursor?: string; limit?: number };

type NoteResponse = ApiResponse<Note>;
type NotesResponse = ApiResponse<{ notes: Note[]; next_cursor: string | null }>;

export type { NoteSource, Note, CreateNoteBody, UpdateNoteBody, NotesQuery, NoteResponse, NotesResponse };
