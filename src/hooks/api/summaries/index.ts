import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import * as LocalSummaries from '@/db/summaries';
import { useLiveQuery } from '@/hooks/api/shared';
import { cancelNotice } from '@/reminders';
import type { Occurrence } from '@/services/types';
import { useRecorder } from '@/store/recorder';
import { useSyncStore } from '@/store/sync';
import { scheduleSync } from '@/sync';
import { resumeRecording, startRecording, stopRecording } from '@/summaries/recorder';

// The recording in progress (any occurrence), for the indicators.
function useRecording() {
  const recording = useRecorder();
  const active = recording.status !== 'idle';
  const isFor = (eventId: string, occurrenceDate: string) =>
    active && recording.eventId === eventId && recording.occurrenceDate === occurrenceDate;
  return { ...recording, active, isFor, stop: () => stopAndReport(), resume: () => resumeRecording() };
}

// Seconds since `startedAt`, ticking while it's set.
function useElapsed(startedAt: number | null) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!startedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  return startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
}

// Summaries in flight (recording, waiting to send, being written, failed) for an occurrence, or all.
// Completed ones drop out once their note is on the device.
function useSummaries({ eventId, occurrenceDate }: { eventId?: string; occurrenceDate?: string } = {}) {
  const { data, loaded } = useLiveQuery(
    () => LocalSummaries.listSummaries({ eventId, occurrenceDate }),
    [eventId, occurrenceDate],
    ['summaries', 'notes'],
  );
  return { summaries: data ?? [], loaded };
}

async function stopAndReport() {
  const kept = await stopRecording();
  if (!kept) Alert.alert('Nothing was picked up', 'Hourglass didn\'t hear anything to summarize, so no notes were made.');
  return kept;
}

function changed() {
  useSyncStore.getState().changed('summaries');
  scheduleSync(500);
}

// Start, stop, retry and discard. Recording works offline; the summary is sent when there's a connection.
function useSummaryActions() {
  async function start(occurrence: Occurrence) {
    return startRecording({
      eventId: occurrence.event.id,
      eventTitle: occurrence.event.title,
      occurrenceDate: occurrence.occurrence_date,
      endsAt: occurrence.ends_at,
    });
  }

  async function retry(id: string) {
    if (await LocalSummaries.retrySummary(id)) changed();
  }

  async function discard(id: string) {
    await LocalSummaries.discardSummary(id);
    await cancelNotice(id);
    useSyncStore.getState().changed('summaries');
  }

  return { start, stop: stopAndReport, retry, discard };
}

export { useRecording, useElapsed, useSummaries, useSummaryActions };
