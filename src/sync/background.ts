import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { syncReminders } from '@/reminders';
import { useSession } from '@/store/session';
import { stopSync, syncWithin } from '@/sync';

// Background sync while the app is closed: the OS (BGTaskScheduler on iOS, WorkManager on Android)
// runs this task at most every 15 minutes, when it chooses. It's a safety net; foreground sync is the
// main path. iOS doesn't run it after the user swipes the app away, Android not after Force Stop. Not
// available in Expo Go: it needs a development build.

const TASK = 'hourglass-background-sync';
const MINIMUM_INTERVAL_MINUTES = 15;
// Kept well inside the OS's window; the expiration listener covers an early cut-off.
const BUDGET_MS = 25 * 1000;

// Defined at import time (from index.ts) so it exists when the OS starts the app with no UI.
TaskManager.defineTask(TASK, async () => {
  try {
    // No screens ran, so load the session ourselves. If the keychain can't be read (still locked since
    // a restart), this leaves the user signed out for this run only; no local data is touched.
    if (useSession.getState().status === 'loading') await useSession.getState().hydrate();
    if (useSession.getState().status !== 'signed-in') return BackgroundTask.BackgroundTaskResult.Success;

    const expiration = BackgroundTask.addExpirationListener(stopSync);
    try {
      await syncWithin(BUDGET_MS);
      // Rolls the reminder window forward and picks up events changed on other devices.
      await syncReminders();
    } finally {
      expiration.remove();
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    console.warn('[sync] background run failed', error);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

async function enableBackgroundSync() {
  // Restricted in Expo Go, or when the user turned off Background App Refresh.
  if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return;
  if (await TaskManager.isTaskRegisteredAsync(TASK)) return;
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: MINIMUM_INTERVAL_MINUTES });
}

async function disableBackgroundSync() {
  if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
}

// Registered while signed in, removed on sign-out.
useSession.subscribe((state, prev) => {
  if (state.status === prev.status) return;
  const change = state.status === 'signed-in' ? enableBackgroundSync() : state.status === 'signed-out' ? disableBackgroundSync() : null;
  change?.catch((error) => console.warn('[sync] background registration failed', error));
});

// Dev builds only: runs the task now, to test it without waiting for the OS.
function testBackgroundSync() {
  return BackgroundTask.triggerTaskWorkerForTestingAsync();
}

export { testBackgroundSync };
