import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { requestReminderPermission } from '@/reminders';

// Whether reminders can show (Profile → Notifications). enable() asks the first time, then sends the
// user to Settings. Re-checked on focus and when coming back from Settings.
function useReminderPermission() {
  const [granted, setGranted] = useState<boolean | null>(null);
  const check = useCallback(() => {
    Notifications.getPermissionsAsync().then((permission) => setGranted(permission.granted));
  }, []);

  useFocusEffect(check);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => subscription.remove();
  }, [check]);

  async function enable() {
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted && current.canAskAgain) setGranted(await requestReminderPermission());
    else Linking.openSettings();
  }

  return { granted, enable };
}

export { useReminderPermission };
