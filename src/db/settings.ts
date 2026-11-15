import { getKv, now, setKv, write } from '@/db';
import { enqueue } from '@/db/queue';
import { getDeviceLocale } from '@/lib/device';
import type { UpdateSettingsBody, UserSettings } from '@/services/types';

const KEY = 'settings';

// The server's defaults, used until the first pull lands.
function defaultSettings(): UserSettings {
  const { timezone, locale } = getDeviceLocale();
  return {
    timezone,
    locale,
    default_reminder_minutes: 10,
    default_event_duration_minutes: 30,
    timezone_behavior: 'FIXED',
    critical_reminders_enabled: false,
    theme: 'SYSTEM',
    notification_sound: 'default',
    updated_at: new Date(0).toISOString(),
  };
}

async function getSettings() {
  return (await getKv<UserSettings>(KEY)) ?? defaultSettings();
}

function updateSettings(body: UpdateSettingsBody) {
  return write(async () => {
    const settings = { ...(await getSettings()), ...body, updated_at: now() };
    await setKv(KEY, settings);
    await enqueue('settings', 'me', 'UPDATE');
    return settings;
  });
}

function settingsServerBody({ updated_at, ...settings }: UserSettings): UpdateSettingsBody {
  return settings;
}

export { getSettings, updateSettings, settingsServerBody, KEY as SETTINGS_KEY };
