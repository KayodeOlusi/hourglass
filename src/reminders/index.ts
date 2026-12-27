import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import { listEvents } from '@/db/events';
import { loadOccurrences } from '@/db/occurrences';
import { dayOffset, formatTime, formatWeekdayDate } from '@/lib/format';
import { platformLabel } from '@/lib/links';
import { DAY_MS } from '@/lib/time';
import type { Occurrence } from '@/services/types';
import { useSession } from '@/store/session';
import { useSyncStore } from '@/store/sync';

// Event reminders are local notifications scheduled on the device (no server push), so they fire
// offline. The OS keeps a limited number pending (64 on iOS), so only the soonest 50 within the next
// 30 days are scheduled; the window rolls forward each time this runs (app start and foreground, any
// event or settings change, and background sync).

const CHANNEL = 'reminders';
const REMINDER_PREFIX = 'reminder:';
const SNOOZE_PREFIX = 'snooze:';
const SUMMARY_PREFIX = 'summary:'; // "trying your AI notes again" (src/summaries)
const WINDOW_DAYS = 30;
const MAX_SCHEDULED = 50;
const DEBOUNCE_MS = 800;

// Action buttons. Android shows at most three.
const CATEGORY = { link: 'reminder-link', noLink: 'reminder' } as const;
const ACTION = {
  join: 'join',
  recordAi: 'record-ai',
  snooze5: 'snooze-5',
  snooze10: 'snooze-10',
} as const;

// Carried on each reminder, for the actions.
type ReminderData = {
  kind: 'reminder';
  eventId: string;
  date: string;
  title: string;
  link: string | null;
  startsAt: string;
  endsAt: string;
  key: string; // changes whenever the reminder should be rescheduled
};

// Banners show while the app is open too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let setUp: Promise<void> | null = null;

function setUpOnce() {
  setUp ??= (async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Event reminders',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
      });
    }
    const snooze5 = { identifier: ACTION.snooze5, buttonTitle: 'Snooze 5 min', options: { opensAppToForeground: false } };
    const snooze10 = { identifier: ACTION.snooze10, buttonTitle: 'Snooze 10 min', options: { opensAppToForeground: false } };
    await Notifications.setNotificationCategoryAsync(CATEGORY.link, [
      { identifier: ACTION.join, buttonTitle: 'Join', options: { opensAppToForeground: true } },
      // Not "join with AI notes": a call on this phone takes the mic, so recording is for a call
      // joined on another device.
      { identifier: ACTION.recordAi, buttonTitle: 'Record AI notes', options: { opensAppToForeground: true } },
      snooze5,
    ]);
    await Notifications.setNotificationCategoryAsync(CATEGORY.noLink, [
      { identifier: ACTION.recordAi, buttonTitle: 'Record AI notes', options: { opensAppToForeground: true } },
      snooze5,
      snooze10,
    ]);
  })().catch((error) => {
    setUp = null;
    throw error;
  });
  return setUp;
}

// "5 minutes", "1 hour 30 minutes".
function spanPhrase(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const parts = [hours && `${hours} hour${hours === 1 ? '' : 's'}`, rest && `${rest} minute${rest === 1 ? '' : 's'}`];
  return parts.filter(Boolean).join(' ') || 'less than a minute';
}

// "Design review starts in 10 minutes", "… is starting now", "… starts tomorrow".
function reminderTitle(title: string, minutes: number) {
  if (minutes === 0) return `${title} is starting now`;
  if (minutes % 1440 === 0) return minutes === 1440 ? `${title} starts tomorrow` : `${title} starts in ${minutes / 1440} days`;
  return `${title} starts in ${spanPhrase(minutes)}`;
}

// Where and when, plus what the buttons can do.
function reminderBody(occurrence: Occurrence, minutes: number, fireAt: number) {
  const { event } = occurrence;
  const platform = event.link_platform && event.link_platform !== 'other' ? platformLabel(event.link_platform) : null;
  const time = formatTime(occurrence.starts_at);
  const days = dayOffset(occurrence.starts_at, new Date(fireAt));
  const when = days === 0 ? time : days === 1 ? `${time} tomorrow` : `${time} on ${formatWeekdayDate(occurrence.starts_at)}`;

  if (minutes === 0) {
    return event.event_link
      ? `Your ${platform ?? 'online'} meeting has begun. Join now so you don't miss the start.`
      : 'Your event has begun. Start AI notes from here to capture it.';
  }
  return event.event_link
    ? `It begins at ${when}${platform ? ` on ${platform}` : ''}. Join from here, or record AI notes if you're joining on another device.`
    : `It begins at ${when}. Snooze it, or start AI notes from here when it begins.`;
}

function reminderContent(occurrence: Occurrence, minutes: number, fireAt: number): Notifications.NotificationContentInput {
  const { event } = occurrence;
  const title = reminderTitle(event.title, minutes);
  const body = reminderBody(occurrence, minutes, fireAt);
  const data: ReminderData = {
    kind: 'reminder',
    eventId: event.id,
    date: occurrence.occurrence_date,
    title: event.title,
    link: event.event_link,
    startsAt: occurrence.starts_at,
    endsAt: occurrence.ends_at,
    key: [fireAt, title, body, event.event_link ?? ''].join('|'),
  };
  return {
    title,
    body,
    data,
    sound: 'default',
    categoryIdentifier: event.event_link ? CATEGORY.link : CATEGORY.noLink,
  };
}

// The reminders that should be pending now, soonest first.
async function wantedReminders() {
  const now = Date.now();
  const occurrences = await loadOccurrences(new Date(now), new Date(now + WINDOW_DAYS * DAY_MS), 1000);
  return occurrences
    .flatMap((occurrence) => {
      const minutes = occurrence.event.reminder_minutes;
      if (minutes === null) return [];
      const fireAt = Date.parse(occurrence.starts_at) - minutes * 60 * 1000;
      return fireAt > now + 1000 ? [{ occurrence, minutes, fireAt }] : [];
    })
    .sort((a, b) => a.fireAt - b.fireAt)
    .slice(0, MAX_SCHEDULED)
    .map(({ occurrence, minutes, fireAt }) => ({
      identifier: `${REMINDER_PREFIX}${occurrence.event.id}:${occurrence.occurrence_date}`,
      fireAt,
      content: reminderContent(occurrence, minutes, fireAt),
    }));
}

async function hasPermission() {
  return (await Notifications.getPermissionsAsync()).granted;
}

// Brings the pending reminders in line with the events: cancels stale ones, schedules missing ones,
// leaves the rest alone.
async function reschedule() {
  if (useSession.getState().status !== 'signed-in' || !(await hasPermission())) return;
  await setUpOnce();
  const wanted = new Map((await wantedReminders()).map((reminder) => [reminder.identifier, reminder]));
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();

  for (const request of scheduled) {
    if (!request.identifier.startsWith(REMINDER_PREFIX)) continue;
    const reminder = wanted.get(request.identifier);
    if (reminder && (request.content.data as ReminderData | undefined)?.key === (reminder.content.data as ReminderData).key) {
      wanted.delete(request.identifier); // already scheduled as it should be
    } else {
      await Notifications.cancelScheduledNotificationAsync(request.identifier);
    }
  }
  for (const reminder of wanted.values()) {
    await Notifications.scheduleNotificationAsync({
      identifier: reminder.identifier,
      content: reminder.content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.fireAt, channelId: CHANNEL },
    });
  }
}

// One run at a time; a request during a run runs once more after it.
let running: Promise<void> | null = null;
let again = false;

function syncReminders(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      try {
        await reschedule();
      } catch (error) {
        console.warn('[reminders] scheduling failed', error);
      }
    } while (again);
  })().finally(() => (running = null));
  return running;
}

// Asks for permission the first time it matters (an event with a reminder exists). Resolves whether
// reminders can be shown.
async function requestReminderPermission() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const result = await Notifications.requestPermissionsAsync();
  if (result.granted) syncReminders();
  return result.granted;
}

async function askIfNeeded() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || !current.canAskAgain) return;
  const events = await listEvents();
  if (events.some((event) => event.reminder_minutes !== null)) await requestReminderPermission();
}

// Shows a notification now (e.g. "recording stopped"), when permission allows.
async function notifyNow(title: string, body: string, data: Record<string, unknown> = {}) {
  if (!(await hasPermission())) return;
  await setUpOnce();
  await Notifications.scheduleNotificationAsync({ content: { title, body, data, sound: 'default' }, trigger: null });
}

// Shows a notification at `date` (e.g. when an AI summary is tried again), replacing the one with the
// same `key`. Cancel it with cancelNotice(key).
async function notifyAt(key: string, date: Date, title: string, body: string, data: Record<string, unknown> = {}) {
  if (!(await hasPermission())) return;
  await setUpOnce();
  await Notifications.scheduleNotificationAsync({
    identifier: `${SUMMARY_PREFIX}${key}`,
    content: { title, body, data, sound: 'default' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
  });
}

async function cancelNotice(key: string) {
  await Notifications.cancelScheduledNotificationAsync(`${SUMMARY_PREFIX}${key}`).catch(() => undefined);
}

// Shows the reminder again in `minutes`.
async function snoozeReminder(data: ReminderData, minutes: number) {
  await setUpOnce();
  const fireAt = Date.now() + minutes * 60 * 1000;
  const left = Math.ceil((Date.parse(data.startsAt) - fireAt) / 60000);
  const started = left <= 0;
  const title = started ? `${data.title} has started` : `${data.title} starts in ${spanPhrase(left)}`;
  const body = started
    ? `You snoozed this reminder. ${data.link ? 'Join now to catch up.' : 'Start AI notes from here to capture the rest.'}`
    : `You snoozed this reminder. It begins at ${formatTime(data.startsAt)}.`;
  await Notifications.scheduleNotificationAsync({
    identifier: `${SNOOZE_PREFIX}${data.eventId}:${data.date}`,
    content: {
      title,
      body,
      data: { ...data, key: `snooze|${minutes}` },
      sound: 'default',
      categoryIdentifier: data.link ? CATEGORY.link : CATEGORY.noLink,
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fireAt, channelId: CHANNEL },
  });
}

async function cancelAllReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((request) => [REMINDER_PREFIX, SNOOZE_PREFIX, SUMMARY_PREFIX].some((prefix) => request.identifier.startsWith(prefix)))
      .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)),
  );
}

// Runs while signed in (root layout): reschedules on start, on returning to the app, and after any
// change to events or settings (local edits and synced ones).
function startReminders() {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const later = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      syncReminders();
    }, DEBOUNCE_MS);
  };

  askIfNeeded().catch(() => undefined);
  syncReminders();

  const versions = useSyncStore.subscribe((state, prev) => {
    if (state.versions.events !== prev.versions.events || state.versions.settings !== prev.versions.settings) later();
  });
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') later();
  });
  return () => {
    if (timer) clearTimeout(timer);
    versions();
    appState.remove();
  };
}

// Signing out removes this user's reminders from the device.
useSession.subscribe((state, prev) => {
  if (prev.status === 'signed-in' && state.status === 'signed-out') {
    cancelAllReminders().catch((error) => console.warn('[reminders] cancel failed', error));
  }
});

function isReminderData(data: unknown): data is ReminderData {
  return typeof data === 'object' && data !== null && (data as ReminderData).kind === 'reminder';
}

export {
  ACTION as REMINDER_ACTION,
  startReminders,
  syncReminders,
  requestReminderPermission,
  notifyNow,
  notifyAt,
  cancelNotice,
  snoozeReminder,
  isReminderData,
};
export type { ReminderData };
