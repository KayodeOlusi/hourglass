import type { ApiResponse } from './api';

// Worked out by the server from event_link.
type LinkPlatform = 'zoom' | 'meet' | 'teams' | 'webex' | 'other';

type Event = {
  id: string;
  title: string;
  description: string | null;
  event_link: string | null;
  link_platform: LinkPlatform | null;
  start_time: string; // first occurrence (ISO)
  end_time: string;
  duration_minutes: number;
  timezone: string; // IANA
  recurrence_rule: string | null; // RRULE without DTSTART, e.g. FREQ=WEEKLY;BYDAY=MO; null = one-off
  is_recurring: boolean;
  reminder_minutes: number | null; // null = "Remind me" off
  created_at: string;
  updated_at: string;
  deleted_at?: string | null; // set on deleted records in the sync feed
};

// One instance of an event on the timeline (Home "Up next" / "Upcoming"), expanded on the device.
type Occurrence = {
  occurrence_date: string; // YYYY-MM-DD in the event's timezone
  starts_at: string;
  ends_at: string;
  event: Event;
};

// start_time needs an offset (e.g. toISOString()). Omitted duration/timezone/reminder fall back to
// the user's settings.
type CreateEventBody = {
  id?: string;
  title: string;
  start_time: string;
  description?: string | null;
  event_link?: string | null;
  duration_minutes?: number;
  timezone?: string;
  recurrence_rule?: string | null;
  reminder_minutes?: number | null;
};

// Edits apply to the whole series.
type UpdateEventBody = Partial<Omit<CreateEventBody, 'id'>>;

type EventResponse = ApiResponse<Event>;
type EventsResponse = ApiResponse<Event[]>;

export type {
  LinkPlatform,
  Event,
  Occurrence,
  CreateEventBody,
  UpdateEventBody,
  EventResponse,
  EventsResponse,
};
