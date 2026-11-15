import { db } from '@/db';
import { listEvents } from '@/db/events';
import { getSettings } from '@/db/settings';
import { useLiveQuery } from '@/hooks/api/shared';
import { getDeviceLocale } from '@/lib/device';
import { dayOffset, formatTime, formatWeekdayDate } from '@/lib/format';
import { occurrencesBetween } from '@/lib/recurrence';
import { DAY_MS } from '@/lib/time';

type ActivityKind = 'starting' | 'reminder' | 'note' | 'scheduled' | 'saved';

type ActivityItem = {
  id: string;
  kind: ActivityKind;
  text: string;
  at: string; // ISO time shown under the text
  unread: boolean; // gold dot: still ahead of us today
  eventId: string;
  occurrenceDate?: string;
};

const HOUR = 60 * 60 * 1000;

// The Activity feed, built on the device from local events and notes (the server has no feed yet):
// today's upcoming starts and reminders, notes written, and events scheduled, newest first.
async function loadActivity(): Promise<ActivityItem[]> {
  const now = Date.now();
  const [events, settings, notes] = await Promise.all([
    listEvents(),
    getSettings(),
    db.getAllAsync<{ id: string; event_id: string; occurrence_date: string; event_title: string | null; created_at: string; updated_at: string }>(
      `SELECT notes.id, notes.event_id, notes.occurrence_date, notes.created_at, notes.updated_at, events.title AS event_title
       FROM notes JOIN events ON events.id = notes.event_id ORDER BY notes.updated_at DESC LIMIT 30`,
    ),
  ]);
  const deviceZone = getDeviceLocale().timezone;
  const items: ActivityItem[] = [];

  // Today's events that haven't started: "starts in…" / the reminder line.
  for (const event of events) {
    const zone = settings.timezone_behavior === 'FLOATING' ? deviceZone : event.timezone;
    for (const o of occurrencesBetween(event, new Date(now), new Date(now + DAY_MS), zone)) {
      const startsAt = Date.parse(o.starts_at);
      if (startsAt <= now || dayOffset(o.starts_at) !== 0) continue;
      const hours = Math.round((startsAt - now) / HOUR);
      const reminderAt = event.reminder_minutes === null ? null : startsAt - event.reminder_minutes * 60 * 1000;
      const base = { eventId: event.id, occurrenceDate: o.occurrence_date, unread: true };
      if (startsAt - now <= 2 * HOUR) {
        const until = hours >= 1 ? `in ${hours} hour${hours === 1 ? '' : 's'}` : `in ${Math.max(1, Math.round((startsAt - now) / 60000))} min`;
        items.push({ ...base, id: `start-${event.id}-${o.occurrence_date}`, kind: 'starting', text: `${event.title} starts ${until}.`, at: new Date(now).toISOString() });
      } else {
        items.push({
          ...base,
          id: `remind-${event.id}-${o.occurrence_date}`,
          kind: 'reminder',
          text: `Reminder: ${event.title} at ${formatTime(o.starts_at)} today.`,
          at: new Date(reminderAt && reminderAt < now ? reminderAt : now).toISOString(),
        });
      }
    }
    // When it was scheduled, with its next date.
    const next = occurrencesBetween(event, new Date(now), new Date(now + 366 * DAY_MS), settings.timezone_behavior === 'FLOATING' ? deviceZone : event.timezone)[0];
    if (next) {
      const offset = dayOffset(next.starts_at);
      const when = offset === 0 ? 'today' : offset === 1 ? 'tomorrow' : `on ${formatWeekdayDate(next.starts_at)}`;
      items.push({
        id: `scheduled-${event.id}`,
        kind: 'scheduled',
        text: `${event.title} is set for ${when} at ${formatTime(next.starts_at)}.`,
        at: event.created_at,
        unread: false,
        eventId: event.id,
      });
    }
  }

  for (const note of notes) {
    const isNew = Date.parse(note.updated_at) - Date.parse(note.created_at) < 60 * 1000;
    items.push({
      id: `note-${note.id}`,
      kind: isNew ? 'note' : 'saved',
      text: isNew ? `You added notes to ${note.event_title}.` : `Your notes for ${note.event_title} were saved.`,
      at: note.updated_at,
      unread: false,
      eventId: note.event_id,
      occurrenceDate: note.occurrence_date,
    });
  }

  return items.sort((a, b) => Number(b.unread) - Number(a.unread) || b.at.localeCompare(a.at)).slice(0, 40);
}

// Activity tab: `today` and `earlier` sections.
function useActivity() {
  const { data, loaded } = useLiveQuery(loadActivity, [], ['events', 'notes', 'settings']);
  const items = data ?? [];
  return {
    today: items.filter((item) => item.unread || dayOffset(item.at) === 0),
    earlier: items.filter((item) => !item.unread && dayOffset(item.at) !== 0),
    loaded,
  };
}

export { useActivity };
export type { ActivityItem, ActivityKind };
