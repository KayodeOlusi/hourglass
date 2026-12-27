// The background sync task must be defined before anything else runs, including when the OS starts
// the app in the background with no UI (no screens render then, so it can't live in a route file).
import './src/sync/background';
// Notification actions (e.g. Snooze) can also start the app in the background.
import './src/reminders/responses';
import 'expo-router/entry';
