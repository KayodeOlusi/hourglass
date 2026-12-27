import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import * as TaskManager from 'expo-task-manager';
import { useEffect } from 'react';
import { Alert, Linking, Platform } from 'react-native';

import { isReminderData, REMINDER_ACTION, snoozeReminder } from '@/reminders';
import { startRecording } from '@/summaries/recorder';

// What happens when the user taps a reminder or one of its buttons.
// - Snooze runs without opening the app: iOS wakes the app in the background and the listener below
//   gets it; on Android the background task does. Both may fire on Android; a snooze replaces the
//   last one for that occurrence, so it still happens once.
// - Everything else opens the app (useNotificationResponses, mounted once signed in).

const ACTIONS_TASK = 'hourglass-notification-actions';

async function handleSnooze(response: Notifications.NotificationResponse) {
  const data = response.notification.request.content.data;
  const minutes =
    response.actionIdentifier === REMINDER_ACTION.snooze5 ? 5 : response.actionIdentifier === REMINDER_ACTION.snooze10 ? 10 : 0;
  if (!minutes || !isReminderData(data)) return false;
  await snoozeReminder(data, minutes);
  await Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => undefined);
  return true;
}

// Loaded from index.ts, so these exist when the OS starts the app for an action.
TaskManager.defineTask(ACTIONS_TASK, async ({ data }) => {
  if (data && typeof data === 'object' && 'actionIdentifier' in data) {
    await handleSnooze(data as Notifications.NotificationResponse).catch((error) => console.warn('[reminders] snooze failed', error));
  }
  return Notifications.BackgroundNotificationTaskResult.NoData;
});
if (Platform.OS === 'android') Notifications.registerTaskAsync(ACTIONS_TASK).catch(() => undefined);

Notifications.addNotificationResponseReceivedListener((response) => {
  handleSnooze(response).catch((error) => console.warn('[reminders] snooze failed', error));
});

const isSnooze = (action: string) => action === REMINDER_ACTION.snooze5 || action === REMINDER_ACTION.snooze10;

function openLink(link: string) {
  Linking.openURL(link).catch(() => Alert.alert("Couldn't open the link", link));
}

async function openResponse(response: Notifications.NotificationResponse) {
  const action = response.actionIdentifier;
  if (isSnooze(action)) return;
  const data = response.notification.request.content.data as Record<string, unknown> | undefined;

  if (isReminderData(data)) {
    router.push({ pathname: '/event/[id]', params: { id: data.eventId, date: data.date } });
    if (action === REMINDER_ACTION.recordAi) {
      await startRecording({ eventId: data.eventId, eventTitle: data.title, occurrenceDate: data.date, endsAt: data.endsAt });
    }
    if (data.link && action === REMINDER_ACTION.join) openLink(data.link);
    return;
  }
  // "AI notes on the way" and other notices about an occurrence.
  if (typeof data?.eventId === 'string') {
    router.push({
      pathname: '/event/[id]',
      params: { id: data.eventId, ...(typeof data.date === 'string' && { date: data.date }) },
    });
  }
}

// Mounted while signed in: handles the tap that opened the app, then any later ones.
function useNotificationResponses() {
  useEffect(() => {
    const handled = new Set<string>();
    const handle = (response: Notifications.NotificationResponse) => {
      const key = `${response.notification.request.identifier}|${response.notification.date}|${response.actionIdentifier}`;
      if (handled.has(key)) return;
      handled.add(key);
      openResponse(response).catch((error) => console.warn('[reminders] open failed', error));
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      handle(last);
      Notifications.clearLastNotificationResponse();
    }
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    return () => subscription.remove();
  }, []);
}

export { useNotificationResponses };
