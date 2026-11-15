import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import type { User } from '@/services/types';

const KEYS = { access: 'session.access', refresh: 'session.refresh', user: 'session.user' } as const;

// Background sync usually runs while the phone is locked, so the session must be readable after the
// first unlock (the default only allows reads while unlocked). Stays on this device.
const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
// Set once existing items have been re-saved with STORE_OPTIONS.
const ACCESS_MIGRATED = 'session.access_migrated';

const save = (key: string, value: string) => SecureStore.setItemAsync(key, value, STORE_OPTIONS);

// The keychain keeps an item's original access level when it's overwritten, so older items are
// deleted and saved again.
async function migrateAccess(values: Record<string, string | null>) {
  if (await SecureStore.getItemAsync(ACCESS_MIGRATED)) return;
  for (const [key, value] of Object.entries(values)) {
    if (value === null) continue;
    await SecureStore.deleteItemAsync(key);
    await save(key, value);
  }
  await save(ACCESS_MIGRATED, '1');
}

type Session = {
  user: User;
  accessToken: string;
  refreshToken: string;
};

type SessionState = {
  status: 'loading' | 'signed-in' | 'signed-out';
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  hydrate: () => Promise<void>;
  setSession: (session: Session) => Promise<void>;
  setTokens: (accessToken: string, refreshToken: string) => Promise<void>;
  setUser: (user: User) => Promise<void>;
  clear: () => Promise<void>;
};

// Signed-in user and tokens. Tokens live in the Keychain/Keystore; the store mirrors them in memory
// so the HTTP client (outside React) can read them with useSession.getState().
const useSession = create<SessionState>((set) => ({
  status: 'loading',
  user: null,
  accessToken: null,
  refreshToken: null,

  async hydrate() {
    try {
      const [accessToken, refreshToken, user] = await Promise.all([
        SecureStore.getItemAsync(KEYS.access),
        SecureStore.getItemAsync(KEYS.refresh),
        SecureStore.getItemAsync(KEYS.user),
      ]);
      if (!refreshToken || !user) return set({ status: 'signed-out' });
      await migrateAccess({ [KEYS.access]: accessToken, [KEYS.refresh]: refreshToken, [KEYS.user]: user }).catch(() => {});
      set({ status: 'signed-in', accessToken, refreshToken, user: JSON.parse(user) });
    } catch {
      set({ status: 'signed-out' }); // unreadable storage: start over rather than hang on the splash
    }
  },

  async setSession({ user, accessToken, refreshToken }) {
    await Promise.all([
      save(KEYS.access, accessToken),
      save(KEYS.refresh, refreshToken),
      save(KEYS.user, JSON.stringify(user)),
    ]);
    set({ status: 'signed-in', user, accessToken, refreshToken });
  },

  async setTokens(accessToken, refreshToken) {
    await Promise.all([
      save(KEYS.access, accessToken),
      save(KEYS.refresh, refreshToken),
    ]);
    set({ accessToken, refreshToken });
  },

  async setUser(user) {
    await save(KEYS.user, JSON.stringify(user));
    set({ user });
  },

  async clear() {
    await Promise.all(Object.values(KEYS).map((key) => SecureStore.deleteItemAsync(key)));
    set({ status: 'signed-out', user: null, accessToken: null, refreshToken: null });
  },
}));

export { useSession };
