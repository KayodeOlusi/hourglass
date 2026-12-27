import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

// The current time (ms), refreshed every `intervalMs`, on focus and on returning to the app. Pass it
// into time-based formatting (e.g. formatUntil(start, end, new Date(now))) so the text recomputes:
// the React Compiler caches calls whose arguments haven't changed.
function useNow(intervalMs: number) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && setNow(Date.now()));
    return () => subscription.remove();
  }, []);

  useFocusEffect(useCallback(() => setNow(Date.now()), []));

  return now;
}

export { useNow };
