import { useState } from 'react';
import { Alert } from 'react-native';

import { db, getKv, setKv, write } from '@/db';
import { listEvents } from '@/db/events';
import { getSettings, updateSettings as saveSettings } from '@/db/settings';
import { useLiveQuery } from '@/hooks/api/shared';
import { getDeviceLocale } from '@/lib/device';
import { occurrencesBetween } from '@/lib/recurrence';
import { weekBounds } from '@/lib/time';
import { errorMessage } from '@/services/http';
import { UserRequests } from '@/services/requests';
import type { UpdateProfileBody, UpdateSettingsBody, UserStats } from '@/services/types';
import { useSession } from '@/store/session';
import { useSyncStore } from '@/store/sync';
import { scheduleSync } from '@/sync';

// Profile header: the signed-in user (cached in the session, refreshed by each sync). Editing the
// profile and deleting the account need a connection.
function useProfile() {
  const user = useSession((state) => state.user);
  const [pending, setPending] = useState<'update' | 'delete' | null>(null);

  async function updateProfile(body: UpdateProfileBody) {
    if (pending) return false;
    setPending('update');
    try {
      const { data } = await UserRequests.updateProfile(body);
      await useSession.getState().setUser(data);
      return true;
    } catch (e) {
      Alert.alert("Couldn't save profile", errorMessage(e));
      return false;
    } finally {
      setPending(null);
    }
  }

  // Deletes the account, then signs out here (which clears this device's data).
  async function deleteAccount() {
    if (pending) return false;
    setPending('delete');
    try {
      await UserRequests.deleteAccount();
      await useSession.getState().clear();
      return true;
    } catch (e) {
      Alert.alert("Couldn't delete account", errorMessage(e));
      return false;
    } finally {
      setPending(null);
    }
  }

  return { user, updateProfile, deleteAccount, pending };
}

// Profile counters (Events / This week / Notes), counted on the device so they work offline.
async function loadStats(): Promise<UserStats> {
  const [events, notes, settings] = await Promise.all([
    listEvents(),
    db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM notes'),
    getSettings(),
  ]);
  const deviceZone = getDeviceLocale().timezone;
  const week = weekBounds(new Date(), deviceZone);
  const thisWeek = events.reduce((sum, event) => {
    const zone = settings.timezone_behavior === 'FLOATING' ? deviceZone : event.timezone;
    return sum + occurrencesBetween(event, week.start, week.end, zone).length;
  }, 0);
  return { events: events.length, this_week: thisWeek, notes: notes?.count ?? 0 };
}

function useStats() {
  const { data, loaded } = useLiveQuery(loadStats, [], ['events', 'notes', 'settings']);
  return { stats: data, loaded };
}

// Settings rows (default reminder time, etc.). Changes save on the device and sync in the background.
function useSettings() {
  const { data, loaded } = useLiveQuery(getSettings, [], ['settings']);

  async function updateSettings(body: UpdateSettingsBody) {
    await saveSettings(body);
    useSyncStore.getState().changed('settings');
    scheduleSync();
  }

  return { settings: data, loaded, updateSettings };
}

// AI summaries waitlist (Figma 413:1809). There's no backend for it yet, so the choice is kept on
// the device until there is.
const WAITLIST_KEY = 'ai_waitlist_joined';

function useAiWaitlist() {
  const { data } = useLiveQuery(async () => Boolean(await getKv<boolean>(WAITLIST_KEY)), [], ['settings']);

  async function join() {
    await write(() => setKv(WAITLIST_KEY, true));
    useSyncStore.getState().changed('settings');
  }

  return { joined: data ?? false, join };
}

export { useProfile, useStats, useSettings, useAiWaitlist };
