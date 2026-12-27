import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  Bell,
  BellRinging,
  BellSlash,
  CalendarDots,
  CaretLeft,
  Check,
  Copy,
  Link as LinkIcon,
  NotePencil,
  PencilSimple,
  VideoCamera,
} from 'phosphor-react-native';
import { useState } from 'react';
import { Alert, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { RecordingBar } from '@/components/ai/recording-bar';
import { SummaryRow } from '@/components/ai/summary-row';
import { Card } from '@/components/global/card';
import { HeroGradient, LinearFill, SvgFill } from '@/components/global/gradient';
import { IconButton } from '@/components/global/icon-button';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { AiBanner } from '@/components/notes/ai-banner';
import { NoteCard } from '@/components/notes/note-card';
import { useEventActions, useOccurrence } from '@/hooks/api/events';
import { useNotes } from '@/hooks/api/notes';
import { useRecording, useSummaries } from '@/hooks/api/summaries';
import { useSettings } from '@/hooks/api/user';
import { formatLeadTime, formatTimeRange, formatWeekdayDate } from '@/lib/format';
import { displayLink, platformLabel } from '@/lib/links';
import { fonts, radius, spacing, useTheme } from '@/theme';

const REPEAT_LABELS: Record<string, string> = {
  'FREQ=DAILY': 'Repeats daily',
  'FREQ=WEEKLY': 'Repeats weekly',
  'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR': 'Repeats every weekday',
  'FREQ=MONTHLY': 'Repeats monthly',
  'FREQ=YEARLY': 'Repeats yearly',
};

// Event detail (Figma 413:903) for one occurrence (`date`), or the next one.
export default function EventDetailScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { occurrence, loaded } = useOccurrence(id, date);
  const { notes } = useNotes({ event_id: id, occurrence_date: occurrence?.occurrence_date });
  const { updateEvent } = useEventActions();
  const { settings } = useSettings();
  const recording = useRecording();
  const { summaries } = useSummaries({ eventId: id, occurrenceDate: occurrence?.occurrence_date });
  const [copied, setCopied] = useState(false);
  const [now] = useState(Date.now); // when the screen opened

  if (!occurrence) {
    return (
      <View style={[styles.screen, styles.missing, { backgroundColor: colors.bg }]}>
        {loaded && (
          <>
            <Text variant="cardTitle">This event was deleted</Text>
            <Touchable onPress={() => router.back()}>
              <Text color="gold">Go back</Text>
            </Touchable>
          </>
        )}
      </View>
    );
  }

  const { event } = occurrence;
  const ios = Platform.OS === 'ios';
  const occurrenceParams = { eventId: event.id, date: occurrence.occurrence_date };

  // Latest note for this occurrence, or a new one.
  const openNotes = () =>
    router.push({ pathname: '/note/[id]', params: { id: notes[0]?.id ?? 'new', ...occurrenceParams } });

  const recordingThis = recording.isFor(event.id, occurrence.occurrence_date);
  const hasSummary = recordingThis || summaries.length > 0 || notes.some((note) => note.source === 'ai_summary');
  const ended = Date.parse(occurrence.ends_at) < now;
  const aiParams = { eventId: event.id, date: occurrence.occurrence_date };

  // Opens the link in its app (or the browser), with the occurrence's notes ready for when you're back.
  // AI notes aren't offered here: a call on this phone takes the mic (see src/summaries/recorder.ts).
  const join = async () => {
    if (!event.event_link) return router.push({ pathname: '/event/edit', params: { id: event.id } });
    openNotes();
    const opened = await Linking.openURL(event.event_link).then(() => true, () => false);
    if (!opened) Alert.alert("Couldn't open the link", event.event_link);
  };

  const toggleReminder = () =>
    updateEvent(event.id, {
      reminder_minutes: event.reminder_minutes === null ? (settings?.default_reminder_minutes ?? 10) : null,
    });

  const copyLink = async () => {
    if (!event.event_link) return;
    await Clipboard.setStringAsync(event.event_link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const repeat = event.recurrence_rule ? (REPEAT_LABELS[event.recurrence_rule] ?? 'Repeats') : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={styles.hero}>
          <HeroGradient />
          <BottomShade />
          <View style={[styles.heroBar, { top: insets.top + 6 }]}>
            <IconButton icon={ios ? CaretLeft : ArrowLeft} label="Back" onPress={() => router.back()} weight={ios ? 'bold' : 'regular'} />
            <View style={styles.heroActions}>
              <IconButton
                icon={event.reminder_minutes === null ? BellSlash : Bell}
                label={event.reminder_minutes === null ? 'Turn reminder on' : 'Turn reminder off'}
                onPress={toggleReminder}
              />
              <IconButton
                icon={PencilSimple}
                label="Edit event"
                onPress={() => router.push({ pathname: '/event/edit', params: { id: event.id } })}
              />
            </View>
          </View>
          <View style={styles.heroBottom}>
            <View style={styles.chip}>
              <VideoCamera size={14} color="#FFFFFF" />
              <Text style={styles.chipText}>{event.event_link ? `${platformLabel(event.link_platform)} event` : 'Online event'}</Text>
            </View>
            <Text variant="heroTitle" style={styles.heroTitle} numberOfLines={3}>
              {event.title}
            </Text>
          </View>
        </View>

        <View style={styles.body}>
          <Card>
            <View style={[styles.infoRow, { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
              <CalendarDots size={20} color={colors.gold} />
              <View style={styles.flex}>
                <Text variant="rowTitle">{formatWeekdayDate(occurrence.starts_at)}</Text>
                <Text variant="label" color="dim" style={styles.sub}>
                  {formatTimeRange(occurrence.starts_at, occurrence.ends_at)}
                  {repeat ? ` · ${repeat}` : ''}
                </Text>
              </View>
            </View>
            <View style={styles.infoRow}>
              <BellRinging size={20} color={colors.gold} />
              <View style={styles.flex}>
                <Text variant="rowTitle">Reminder</Text>
                <Text variant="label" color="dim" style={styles.sub}>
                  {formatLeadTime(event.reminder_minutes)}
                </Text>
              </View>
            </View>
          </Card>

          {event.event_link && (
            <Card tone="soft">
              <Touchable onPress={copyLink} style={styles.link} accessibilityLabel="Copy meeting link">
                <View style={[styles.linkTile, { backgroundColor: colors.navy }]}>
                  <LinkIcon size={13} color={colors.onNavy} weight="bold" />
                </View>
                <View style={styles.flex}>
                  <Text variant="caption" color="dim">
                    Meeting link
                  </Text>
                  <Text style={[styles.linkText, { color: colors.navy }]} numberOfLines={1}>
                    {displayLink(event.event_link)}
                  </Text>
                </View>
                {copied ? <Check size={18} color={colors.gold} weight="bold" /> : <Copy size={18} color={colors.navy} />}
              </Touchable>
            </Card>
          )}

          <Text variant="cardTitle" style={styles.notesTitle}>
            Notes
          </Text>
          <Text variant="paragraph" color="dim">
            {event.description || 'No description.'}
          </Text>
          {recordingThis && <RecordingBar style={styles.recording} />}
          {summaries.map((summary) => (
            <SummaryRow key={summary.id} summary={summary} />
          ))}
          {!hasSummary && !ended && !recording.active && (
            <AiBanner
              compact
              title="Summarize with AI"
              subtitle="Record the event — get notes automatically"
              onPress={() => router.push({ pathname: '/ai', params: aiParams })}
            />
          )}
          {notes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              onPress={() => router.push({ pathname: '/note/[id]', params: { id: note.id } })}
            />
          ))}
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Touchable onPress={openNotes} accessibilityLabel="Take notes" style={[styles.notesButton, { borderColor: colors.border }]}>
          <NotePencil size={21} color={colors.text} />
        </Touchable>
        <Touchable onPress={join} rippleColor="rgba(255,255,255,0.25)" style={styles.join}>
          <LinearFill />
          <VideoCamera size={19} color="#FFFFFF" weight="fill" />
          <Text style={styles.joinText}>{event.event_link ? 'Join event' : 'Add meeting link'}</Text>
        </Touchable>
      </View>
    </View>
  );
}

// Darkens the header's lower half so the white title reads well.
function BottomShade() {
  return (
    <SvgFill>
      <Defs>
        <LinearGradient id="shade" x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor="#0A1022" stopOpacity={0.5} />
          <Stop offset="0.55" stopColor="#0A1022" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#shade)" />
    </SvgFill>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  flex: { flex: 1 },
  hero: { height: 280, overflow: 'hidden' },
  heroBar: { position: 'absolute', left: 18, right: 18, flexDirection: 'row', justifyContent: 'space-between' },
  heroActions: { flexDirection: 'row', gap: 10 },
  heroBottom: { position: 'absolute', left: 20, right: 20, bottom: 20, gap: 10 },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  chipText: { fontFamily: fonts.medium, fontSize: 12, color: '#FFFFFF' },
  heroTitle: { color: '#FFFFFF', lineHeight: 30.24 },
  body: { paddingHorizontal: spacing.screenX, paddingVertical: 18, gap: 7.5 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 15 },
  sub: { fontFamily: fonts.regular, marginTop: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 17, paddingVertical: 16 },
  linkTile: { width: 22, height: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontFamily: fonts.semibold, fontSize: 14.5 },
  notesTitle: { paddingTop: 14.5 },
  recording: { marginTop: 4 },
  footer: { flexDirection: 'row', gap: 11, paddingTop: 15, paddingHorizontal: 20, borderTopWidth: 1 },
  notesButton: { width: 54, borderWidth: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  join: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    padding: 15,
    borderRadius: radius.button,
    overflow: 'hidden',
  },
  joinText: { fontFamily: fonts.semibold, fontSize: 16, color: '#FFFFFF' },
});
