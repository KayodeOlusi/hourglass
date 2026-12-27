import { useState } from 'react';
import { Alert } from 'react-native';

import * as LocalEvents from '@/db/events';
import { loadOccurrences } from '@/db/occurrences';
import { getSettings } from '@/db/settings';
import { useLiveQuery, useSync } from '@/hooks/api/shared';
import { useNow } from '@/hooks/clock';
import { getDeviceLocale } from '@/lib/device';
import { occurrencesBetween, validateSchedule } from '@/lib/recurrence';
import { DAY_MS } from '@/lib/time';
import { requestReminderPermission } from '@/reminders';
import type { CreateEventBody, Event, Occurrence, UpdateEventBody } from '@/services/types';
import { useRecorder } from '@/store/recorder';
import { useSyncStore } from '@/store/sync';
import { scheduleSync } from '@/sync';
import { abortRecording } from '@/summaries/recorder';

// Home: occurrences from now over the next `days` (in-progress ones included). upNext is the hero
// card, upcoming the list under it. `pastDays` also includes recent ones (the note picker). Works
// offline; refresh() syncs with the server, and `refreshing` is true only while a pull-to-refresh is
// syncing. Background syncs (every 10s while an AI summary is being written) don't show the spinner.
function useOccurrences({ days = 30, pastDays = 0, limit = 100 }: { days?: number; pastDays?: number; limit?: number } = {}) {
  const { data, loaded } = useLiveQuery(
    () => {
      const now = Date.now();
      return loadOccurrences(new Date(now - pastDays * DAY_MS), new Date(now + days * DAY_MS), limit);
    },
    [days, pastDays, limit],
    ['events', 'settings'],
  );
  const { refresh: sync } = useSync();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    sync().finally(() => setRefreshing(false));
  };
  // Without past days, an occurrence drops off once it ends, without waiting for the next read.
  const now = useNow(15_000);
  const occurrences = (data ?? []).filter((occurrence) => pastDays > 0 || Date.parse(occurrence.ends_at) > now);
  return { occurrences, upNext: occurrences[0] ?? null, upcoming: occurrences.slice(1), loaded, refreshing, refresh };
}

// One occurrence of an event (detail screen). `date` is its occurrence_date; without it, the next one.
function useOccurrence(eventId: string, date?: string) {
  const { data, loaded } = useLiveQuery(
    async () => {
      const event = await LocalEvents.getEvent(eventId);
      if (!event) return null;
      const settings = await getSettings();
      const zone = settings.timezone_behavior === 'FLOATING' ? getDeviceLocale().timezone : event.timezone;
      // Look a year either side of now for the requested date (or the next one from now).
      const now = Date.now();
      const all = occurrencesBetween(event, new Date(now - 366 * DAY_MS), new Date(now + 366 * DAY_MS), zone);
      const match = date
        ? all.find((o) => o.occurrence_date === date)
        : (all.find((o) => Date.parse(o.ends_at) > now) ?? all.at(-1));
      const fallback = { occurrence_date: date ?? event.start_time.slice(0, 10), starts_at: event.start_time, ends_at: event.end_time };
      return { ...(match ?? fallback), event } as Occurrence & { event: typeof event };
    },
    [eventId, date],
    ['events', 'settings'],
  );
  return { occurrence: data, loaded };
}

// Event detail. `event` is null once loaded if it doesn't exist (e.g. deleted on another device).
function useEvent(id: string) {
  const { data, loaded } = useLiveQuery(() => LocalEvents.getEvent(id), [id], ['events']);
  return { event: data, loaded };
}

// Create sheet and detail actions. Saved locally right away and synced in the background, so they
// work offline. Create/update resolve to the event, or null if it's invalid (shows an alert).
function useEventActions() {
  async function check(schedule: Pick<Event, 'start_time' | 'duration_minutes' | 'timezone' | 'recurrence_rule'>) {
    const error = validateSchedule(schedule);
    if (error) Alert.alert("Couldn't save event", error);
    return !error;
  }

  async function createEvent(body: Omit<CreateEventBody, 'id'>) {
    const settings = await getSettings();
    const defaults = {
      timezone: getDeviceLocale().timezone,
      duration_minutes: settings.default_event_duration_minutes,
      reminder_minutes: settings.default_reminder_minutes,
    };
    const schedule = {
      start_time: body.start_time,
      duration_minutes: body.duration_minutes ?? defaults.duration_minutes,
      timezone: body.timezone ?? defaults.timezone,
      recurrence_rule: body.recurrence_rule ?? null,
    };
    if (!(await check(schedule))) return null;
    const event = await LocalEvents.createEvent(body, defaults);
    changed();
    // The first event with a reminder is when notifications start to matter.
    if (event.reminder_minutes !== null) requestReminderPermission().catch(() => undefined);
    return event;
  }

  async function updateEvent(id: string, body: UpdateEventBody) {
    const current = await LocalEvents.getEvent(id);
    if (!current) return null;
    const schedule = {
      start_time: body.start_time ?? current.start_time,
      duration_minutes: body.duration_minutes ?? current.duration_minutes,
      timezone: body.timezone ?? current.timezone,
      recurrence_rule: body.recurrence_rule === undefined ? current.recurrence_rule : body.recurrence_rule,
    };
    if (!(await check(schedule))) return null;
    const event = await LocalEvents.updateEvent(id, body);
    changed();
    return event;
  }

  async function deleteEvent(id: string) {
    if (useRecorder.getState().eventId === id) abortRecording();
    await LocalEvents.deleteEvent(id);
    useSyncStore.getState().changed('events', 'notes', 'summaries');
    scheduleSync();
  }

  return { createEvent, updateEvent, deleteEvent };
}

function changed() {
  useSyncStore.getState().changed('events');
  scheduleSync();
}

export { useOccurrences, useOccurrence, useEvent, useEventActions };
