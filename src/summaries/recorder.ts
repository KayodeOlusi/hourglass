import { randomUUID } from 'expo-crypto';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { Alert, AppState, Linking } from 'react-native';

import { appendTranscript, finishRecording, startSummary } from '@/db/summaries';
import { getDeviceLocale } from '@/lib/device';
import { notifyNow } from '@/reminders';
import { IDLE_RECORDER, useRecorder } from '@/store/recorder';
import { useSession } from '@/store/session';
import { useSyncStore } from '@/store/sync';
import { scheduleSync } from '@/sync';

// Records an occurrence for its AI summary. The phone's speech recognizer turns what the mic hears
// into text, on the device when it can and otherwise with the platform's speech service; no audio is
// kept. Each finished phrase is saved to the local database straight away, so a crash loses at most
// the phrase in progress. On iOS it keeps listening in the background (the "audio" background mode).
//
// It only hears what's said or played out loud nearby. When another app takes the mic, the recording
// pauses, because iOS won't hand the mic back to an app in the background. Calls take the mic, so a
// meeting joined on this same phone always does this. The recording resumes when the user is back in
// Hourglass, or taps the paused bar.

const AFTER_END_MS = 15 * 60 * 1000; // keeps going a little past the scheduled end
const MAX_RECORDING_MS = 4 * 60 * 60 * 1000;
const RESTART_DELAY_MS = 400;
const STOP_TIMEOUT_MS = 4000;
// The recognizer ends now and then (silence, a time limit, an interruption), and it's restarted. If it
// keeps ending straight away, the mic isn't available.
const RAPID_END_MS = 3000;
const MAX_RAPID_ENDS = 4;

type RecognizerError = { code: string; message: string };

// Speech recognition itself isn't working (Dictation is off, the language isn't supported, the
// recognizer couldn't be created), as opposed to the mic being taken.
const recognizerFailed = (error: RecognizerError | null) =>
  !!error && (error.code === 'service-not-allowed' || error.code === 'language-not-supported' || /recogni[sz]er/i.test(error.message));

// Another app has the mic (a call, the meeting app, a recording): an interruption, or a failure to
// start the audio session.
const micTaken = (error: RecognizerError | null) =>
  !!error && !recognizerFailed(error) && (error.code === 'interrupted' || error.code === 'busy' || error.code === 'audio-capture');

let subscriptions: { remove: () => void }[] = [];
let wantsToListen = false;
let interim = '';
let heardWords = 0;
let saving: Promise<unknown> = Promise.resolve();
let sessionStartedAt = 0;
let sessionHeard = false; // the current recognizer session produced a result
let sessionOnDevice = false;
let sessionError: RecognizerError | null = null;
let onDeviceFailed = false; // on-device recognition broke during this recording; use Apple's servers
let rapidEnds = 0;
let resuming = false; // trying again after a pause; a failure doesn't announce a second pause
let stopAt = 0;
let autoStop: ReturnType<typeof setTimeout> | null = null;
let ended: (() => void) | null = null;

const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

// The best recognizer language for the device's, preferring ones that work on the device.
async function chooseLanguage() {
  const wanted = getDeviceLocale().locale;
  const onDeviceSupported = ExpoSpeechRecognitionModule.supportsOnDeviceRecognition();
  let available: string[] = [];
  let installed: string[] = [];
  try {
    const supported = await ExpoSpeechRecognitionModule.getSupportedLocales({});
    available = supported.locales;
    installed = supported.installedLocales;
  } catch {
    // Not available on this OS version; use the device's language as is.
  }
  const pool = onDeviceSupported && installed.length ? installed : available;
  const lang = pickLocale(wanted, pool);
  return { lang, onDevice: onDeviceSupported && (installed.length === 0 || installed.includes(lang)) };
}

function pickLocale(wanted: string, available: string[]) {
  if (!available.length) return wanted;
  const norm = (locale: string) => locale.replace('_', '-').toLowerCase();
  const language = norm(wanted).split('-')[0];
  return (
    available.find((locale) => norm(locale) === norm(wanted)) ??
    available.find((locale) => norm(locale).split('-')[0] === language) ??
    available.find((locale) => norm(locale) === 'en-us') ??
    available[0]
  );
}

async function ensurePermission() {
  const current = await ExpoSpeechRecognitionModule.getPermissionsAsync();
  if (current.granted) return true;
  if (current.canAskAgain) {
    const result = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (result.granted) return true;
  }
  Alert.alert(
    'Microphone access needed',
    'AI notes listen through the microphone and use speech recognition. Turn both on for Hourglass in Settings.',
    [
      { text: 'Not now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ],
  );
  return false;
}

function save(text: string) {
  const summaryId = useRecorder.getState().summaryId;
  const phrase = text.trim();
  if (!summaryId || !phrase) return;
  heardWords += countWords(phrase);
  useRecorder.setState({ words: heardWords });
  saving = saving.then(() => appendTranscript(summaryId, phrase)).catch((error) => console.warn('[ai] save failed', error));
}

// The phrase in progress, once the recognizer won't add to it.
function saveInterim() {
  const text = interim;
  interim = '';
  save(text);
}

async function listen() {
  const { lang, onDevice } = await chooseLanguage();
  sessionStartedAt = Date.now();
  sessionHeard = false;
  sessionError = null;
  sessionOnDevice = onDevice && !onDeviceFailed;
  ExpoSpeechRecognitionModule.start({
    lang,
    interimResults: true,
    continuous: true,
    maxAlternatives: 1,
    requiresOnDeviceRecognition: sessionOnDevice,
    addsPunctuation: true,
    iosTaskHint: 'dictation',
    // Mixes with other audio, so whatever is playing keeps playing while this listens.
    iosCategory: {
      category: 'playAndRecord',
      categoryOptions: ['mixWithOthers', 'allowBluetooth', 'defaultToSpeaker'],
      mode: 'default',
    },
  });
}

// The mic was taken. Wait until the user is back in the app (or taps the bar) to try again: iOS won't
// give the mic to an app in the background, and while a call runs it won't give it at all.
function pause() {
  const state = useRecorder.getState();
  if (state.status !== 'starting' && state.status !== 'listening') return;
  const announce = !resuming;
  resuming = false;
  rapidEnds = 0;
  useRecorder.setState({ status: 'paused' });
  if (!announce) return;

  if (AppState.currentState === 'active') {
    Alert.alert(
      'Microphone in use',
      'Another app, like a call, is using the microphone, so AI notes are paused. Tap the recording bar to carry on once it’s free. A call on this phone always takes the mic, so join calls on another device.',
    );
  } else {
    notifyNow(
      'AI notes paused',
      `Another app is using the microphone, so Hourglass stopped listening to "${state.eventTitle}". Open Hourglass to carry on once it's free.`,
      { kind: 'summary', eventId: state.eventId, date: state.occurrenceDate },
    ).catch(() => undefined);
  }
}

// Picks a paused recording back up, unless it's past the time it would have stopped anyway.
async function resumeRecording() {
  if (useRecorder.getState().status !== 'paused') return;
  if (Date.now() >= stopAt) {
    await stopRecording({ reason: 'ended', stopped: true });
    return;
  }
  resuming = true;
  rapidEnds = 0;
  useRecorder.setState({ status: 'starting' });
  try {
    await listen();
  } catch {
    pause();
  }
}

function restart() {
  if (!wantsToListen) return;
  listen().catch(() => pause());
}

function subscribe() {
  subscriptions = [
    ExpoSpeechRecognitionModule.addListener('start', () => {
      if (useRecorder.getState().status === 'starting') useRecorder.setState({ status: 'listening' });
    }),
    ExpoSpeechRecognitionModule.addListener('result', (event) => {
      sessionHeard = true;
      resuming = false;
      const text = event.results[0]?.transcript ?? '';
      if (event.isFinal) {
        interim = '';
        save(text);
      } else {
        interim = text;
        useRecorder.setState({ words: heardWords + countWords(text) });
      }
    }),
    ExpoSpeechRecognitionModule.addListener('error', (event) => {
      if (event.error !== 'aborted' && event.error !== 'no-speech') {
        sessionError = { code: event.error, message: event.message ?? '' };
        console.warn('[ai] recognizer error', event.error, event.message);
      }
      if (event.error === 'not-allowed') {
        stopRecording({ reason: 'interrupted' });
        ensurePermission();
      }
    }),
    ExpoSpeechRecognitionModule.addListener('end', () => {
      saveInterim();
      if (!wantsToListen) return ended?.();
      if (useRecorder.getState().status === 'paused') return;
      const rapid = Date.now() - sessionStartedAt < RAPID_END_MS;
      if (!rapid) resuming = false;

      if (rapid && !sessionHeard && sessionOnDevice && !micTaken(sessionError)) {
        // The on-device recognizer couldn't start (e.g. its language model is missing or broken):
        // carry on with Apple's server-based recognition instead.
        onDeviceFailed = true;
        restart();
        return;
      }
      if (micTaken(sessionError) && AppState.currentState !== 'active') {
        pause();
        return;
      }
      rapidEnds = rapid ? rapidEnds + 1 : 0;
      if (rapidEnds >= MAX_RAPID_ENDS) {
        // Speech recognition doesn't work here at all, or something keeps taking the mic.
        if (heardWords === 0 && recognizerFailed(sessionError)) stopRecording({ reason: 'unavailable', stopped: true });
        else pause();
        return;
      }
      setTimeout(restart, RESTART_DELAY_MS);
    }),
    AppState.addEventListener('change', (state) => {
      if (state === 'active') resumeRecording();
    }),
  ];
}

function unsubscribe() {
  subscriptions.forEach((subscription) => subscription.remove());
  subscriptions = [];
}

type StartOptions = { eventId: string; eventTitle: string; occurrenceDate: string; endsAt?: string };

// Starts recording an occurrence. Resolves false if it couldn't (no permission, another recording).
async function startRecording({ eventId, eventTitle, occurrenceDate, endsAt }: StartOptions) {
  const current = useRecorder.getState();
  if (current.status !== 'idle') {
    if (current.eventId === eventId && current.occurrenceDate === occurrenceDate) return true;
    Alert.alert('Already recording', `Stop the recording for "${current.eventTitle}" first.`);
    return false;
  }
  if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
    Alert.alert("Can't record", "Speech recognition isn't available on this device right now.");
    return false;
  }
  if (!(await ensurePermission())) return false;

  // In the store before the row exists, so sync never takes it for one left open by a closed app.
  const summaryId = randomUUID();
  wantsToListen = true;
  interim = '';
  heardWords = 0;
  rapidEnds = 0;
  resuming = false;
  onDeviceFailed = false;
  useRecorder.setState({
    status: 'starting',
    summaryId,
    eventId,
    eventTitle,
    occurrenceDate,
    startedAt: Date.now(),
    words: 0,
  });
  await startSummary(summaryId, eventId, occurrenceDate);
  useSyncStore.getState().changed('summaries');

  const scheduledEnd = endsAt ? Date.parse(endsAt) + AFTER_END_MS - Date.now() : MAX_RECORDING_MS;
  const stopIn = Math.min(Math.max(scheduledEnd, 10 * 60 * 1000), MAX_RECORDING_MS);
  stopAt = Date.now() + stopIn;
  autoStop = setTimeout(() => stopRecording({ reason: 'ended' }), stopIn);

  subscribe();
  try {
    await listen();
  } catch (error) {
    console.warn('[ai] start failed', error);
    await stopRecording({ reason: 'interrupted', stopped: true });
    Alert.alert("Couldn't start recording", 'Try again in a moment.');
    return false;
  }
  return true;
}

type StopReason = 'user' | 'ended' | 'interrupted' | 'unavailable';

// Stops the recognizer and waits for its last words ("end"), but not forever.
function waitForEnd() {
  return new Promise<void>((resolve) => {
    const timeout = setTimeout(done, STOP_TIMEOUT_MS);
    function done() {
      clearTimeout(timeout);
      ended = null;
      resolve();
    }
    ended = done;
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      done();
    }
  });
}

// Stops and hands what was heard to the summary queue. Resolves whether anything was heard.
// `stopped`: the recognizer has already ended, so there's nothing to wait for.
async function stopRecording({ reason = 'user', stopped = false }: { reason?: StopReason; stopped?: boolean } = {}) {
  const state = useRecorder.getState();
  if (state.status === 'idle' || state.status === 'stopping' || !state.summaryId) return false;
  wantsToListen = false;
  if (autoStop) clearTimeout(autoStop);
  autoStop = null;
  useRecorder.setState({ status: 'stopping' });

  if (!stopped && state.status !== 'paused') await waitForEnd();
  saveInterim();
  unsubscribe();
  await saving;

  const kept = await finishRecording(state.summaryId);
  useRecorder.setState({ ...IDLE_RECORDER });
  useSyncStore.getState().changed('summaries');
  if (kept) scheduleSync(500);

  if (reason === 'unavailable') {
    const title = "AI notes couldn't start";
    const body = `Speech recognition isn't working on this device right now, so "${state.eventTitle}" wasn't recorded. Check that Dictation is on in Settings, then try again.`;
    if (AppState.currentState === 'active') Alert.alert(title, body);
    else notifyNow(title, body, { kind: 'summary', eventId: state.eventId, date: state.occurrenceDate }).catch(() => undefined);
    return kept;
  }

  // Let the user know when it stopped on its own while they were elsewhere.
  if (reason !== 'user' && AppState.currentState !== 'active') {
    const title = kept ? 'AI notes on the way' : 'Recording stopped';
    const body = kept
      ? `Hourglass stopped recording "${state.eventTitle}" and is writing your notes.`
      : `Nothing was picked up for "${state.eventTitle}".`;
    notifyNow(title, body, { kind: 'summary', eventId: state.eventId, date: state.occurrenceDate }).catch(() => undefined);
  }
  return kept;
}

// Drops the recording without keeping anything (sign-out, or its event was deleted).
function abortRecording() {
  if (useRecorder.getState().status === 'idle') return;
  wantsToListen = false;
  if (autoStop) clearTimeout(autoStop);
  autoStop = null;
  unsubscribe();
  try {
    ExpoSpeechRecognitionModule.abort();
  } catch {
    // already stopped
  }
  interim = '';
  useRecorder.setState({ ...IDLE_RECORDER });
  useSyncStore.getState().changed('summaries');
}

useSession.subscribe((state, prev) => {
  if (prev.status === 'signed-in' && state.status === 'signed-out') abortRecording();
});

export { startRecording, stopRecording, resumeRecording, abortRecording };
