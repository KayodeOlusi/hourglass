import { Frequency, RRule } from 'rrule';

import { DAY_MS, fromFloating, toDateString, toFloating } from '@/lib/time';

// RRULE handling, ported from hourglass-server (lib/pkg/recurrence.ts): the app expands occurrences
// locally so Home works offline, and validates rules the same way so queued events aren't rejected.

const ALLOWED_FREQUENCIES = [Frequency.YEARLY, Frequency.MONTHLY, Frequency.WEEKLY, Frequency.DAILY];
const MAX_COUNT = 1000;

type Schedule = {
  start_time: string;
  duration_minutes: number;
  timezone: string;
  recurrence_rule: string | null;
};

type ExpandedOccurrence = { occurrence_date: string; starts_at: string; ends_at: string };

function normalizeRule(rule: string) {
  return rule.trim().replace(/^RRULE:/i, '').toUpperCase();
}

// Why the rule would be rejected, or null when it's usable.
function validateRule(rule: string) {
  const normalized = normalizeRule(rule);
  if (/DTSTART|TZID|EXDATE|RDATE|[\r\n]/.test(normalized)) {
    return 'Repeat rule must be a single RRULE without DTSTART, TZID, EXDATE or RDATE';
  }
  let options: ReturnType<typeof RRule.parseString>;
  try {
    options = RRule.parseString(normalized);
  } catch {
    return "Repeat rule isn't valid";
  }
  if (options.freq === undefined || !ALLOWED_FREQUENCIES.includes(options.freq)) {
    return 'Events can repeat daily, weekly, monthly or yearly';
  }
  if (options.byhour != null || options.byminute != null || options.bysecond != null) {
    return "Repeat rule can't set a time; it comes from the start time";
  }
  if (options.count != null && options.count > MAX_COUNT) return `Events can repeat at most ${MAX_COUNT} times`;
  return null;
}

// Expanded in the event's own wall-clock time, so a 9:00 weekly stays at 9:00 across DST.
function buildRule(schedule: Schedule) {
  const options = RRule.parseString(normalizeRule(schedule.recurrence_rule!));
  return new RRule({ ...options, dtstart: toFloating(new Date(schedule.start_time), schedule.timezone) });
}

function floatingStarts(schedule: Schedule, after: Date, before: Date) {
  if (!schedule.recurrence_rule) {
    const start = toFloating(new Date(schedule.start_time), schedule.timezone);
    return start >= after && start <= before ? [start] : [];
  }
  return buildRule(schedule).between(after, before, true);
}

// Occurrences overlapping [from, to). `zone` places the wall-clock times: the event's own (FIXED) or
// the device's current one (FLOATING).
function occurrencesBetween(schedule: Schedule, from: Date, to: Date, zone = schedule.timezone): ExpandedOccurrence[] {
  const durationMs = schedule.duration_minutes * 60 * 1000;
  const after = new Date(toFloating(from, zone).getTime() - durationMs - DAY_MS);
  const before = new Date(toFloating(to, zone).getTime() + DAY_MS);

  return floatingStarts(schedule, after, before)
    .map((start) => {
      const startsAt = fromFloating(start, zone);
      return { occurrence_date: toDateString(start), startsAt, endsAt: new Date(startsAt.getTime() + durationMs) };
    })
    .filter((o) => o.startsAt < to && o.endsAt > from)
    .map((o) => ({ occurrence_date: o.occurrence_date, starts_at: o.startsAt.toISOString(), ends_at: o.endsAt.toISOString() }));
}

// Why a schedule can't be saved (bad rule, or a rule that never happens), or null.
function validateSchedule(schedule: Schedule) {
  if (!schedule.recurrence_rule) return null;
  const error = validateRule(schedule.recurrence_rule);
  if (error) return error;
  const first = buildRule(schedule).after(toFloating(new Date(schedule.start_time), schedule.timezone), true);
  return first ? null : 'This repeat rule never happens after the start date';
}

export { normalizeRule, validateRule, validateSchedule, occurrencesBetween };
export type { Schedule, ExpandedOccurrence };
