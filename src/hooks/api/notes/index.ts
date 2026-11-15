import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';

import * as LocalNotes from '@/db/notes';
import { useLiveQuery } from '@/hooks/api/shared';
import type { UpdateNoteBody } from '@/services/types';
import { useSyncStore } from '@/store/sync';
import { scheduleSync } from '@/sync';

const AUTOSAVE_DELAY_MS = 1000;
const PAGE_SIZE = 30;

function changed() {
  useSyncStore.getState().changed('notes');
  scheduleSync();
}

// Notes list (all, or one event / occurrence's), newest first. loadMore() shows another page.
function useNotes({ event_id, occurrence_date }: { event_id?: string; occurrence_date?: string } = {}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { data, loaded } = useLiveQuery(
    () => LocalNotes.listNotes({ event_id, occurrence_date, limit }),
    [event_id, occurrence_date, limit],
    ['notes', 'events'],
  );
  const hasMore = data?.hasMore ?? false;
  const loadMore = useCallback(() => {
    if (hasMore) setLimit((current) => current + PAGE_SIZE);
  }, [hasMore]);
  return { notes: data?.notes ?? [], hasMore, loadMore, loaded };
}

// Note editor: an existing note. `note` is null once loaded if it doesn't exist.
function useNote(id: string) {
  const { data, loaded } = useLiveQuery(() => LocalNotes.getNote(id), [id], ['notes', 'events']);
  return { note: data, loaded };
}

type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved';

type AutosaveTarget = { noteId?: string; eventId: string; occurrenceDate: string };

// Live notes and the note editor: call change({ content }) on every edit. It saves to the device after
// a 1s pause and when the screen closes (sync sends it to the server). Without noteId, the first save
// creates the note.
function useNoteAutosave({ noteId, eventId, occurrenceDate }: AutosaveTarget) {
  const [id] = useState(() => noteId ?? randomUUID());
  const [status, setStatus] = useState<SaveStatus>(noteId ? 'saved' : 'idle');
  const created = useRef(Boolean(noteId));
  const unsaved = useRef<UpdateNoteBody>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const changes = unsaved.current;
    if (!Object.keys(changes).length) return queue.current;
    unsaved.current = {};
    setStatus('saving');
    queue.current = queue.current.then(async () => {
      if (created.current) {
        await LocalNotes.updateNote(id, changes);
      } else {
        await LocalNotes.createNote({ id, event_id: eventId, occurrence_date: occurrenceDate, ...changes });
        created.current = true;
      }
      changed();
      if (!Object.keys(unsaved.current).length) setStatus('saved');
    });
    return queue.current;
  }, [id, eventId, occurrenceDate]);

  const change = useCallback(
    (fields: UpdateNoteBody) => {
      unsaved.current = { ...unsaved.current, ...fields };
      setStatus('unsaved');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, AUTOSAVE_DELAY_MS);
    },
    [flush],
  );

  useEffect(() => () => void flush(), [flush]);

  return { noteId: id, change, flush, status };
}

// Delete from the list or editor; works offline.
function useNoteActions() {
  async function deleteNote(id: string) {
    await LocalNotes.deleteNote(id);
    changed();
  }
  return { deleteNote };
}

export { useNotes, useNote, useNoteAutosave, useNoteActions };
export type { SaveStatus };
