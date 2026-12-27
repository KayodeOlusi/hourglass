import { listEvents } from '@/db/events';
import { getSettings } from '@/db/settings';
import { getDeviceLocale } from '@/lib/device';
import { occurrencesBetween } from '@/lib/recurrence';
import type { Occurrence } from '@/services/types';

// Every occurrence of the user's events overlapping [from, to), soonest first. FLOATING settings
// place events in the device's current time zone, FIXED in the zone they were made in. Used by Home
// and by the reminder scheduler.
async function loadOccurrences(from: Date, to: Date, limit: number) {
  const [events, settings] = await Promise.all([listEvents(), getSettings()]);
  const deviceZone = getDeviceLocale().timezone;
  const occurrences: Occurrence[] = events.flatMap((event) => {
    const zone = settings.timezone_behavior === 'FLOATING' ? deviceZone : event.timezone;
    return occurrencesBetween(event, from, to, zone).map((occurrence) => ({ ...occurrence, event }));
  });
  return occurrences.sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, limit);
}

export { loadOccurrences };
