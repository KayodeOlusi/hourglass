import { router, useLocalSearchParams } from 'expo-router';
import { CheckCircle, Sparkle } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/global/bottom-sheet';
import { LinearFill } from '@/components/global/gradient';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { useOccurrence } from '@/hooks/api/events';
import { useSummaryActions } from '@/hooks/api/summaries';
import { fonts, radius, useTheme } from '@/theme';

// The phone can only record what it hears, and a call on this phone takes the mic, so AI notes are
// for events in the room, or calls joined on another device with the phone nearby.
const POINTS = [
  'Your phone turns speech into text; no audio is saved',
  'For events in the room, or a call on your laptop nearby',
  'A call on this phone takes the mic, so join on another device',
  'Let everyone know you’re recording',
];

// AI notes sheet (Figma 413:1809). With `eventId` + `date` it offers to record that occurrence;
// without, it explains the feature. The route is a transparent modal; the sheet draws itself pinned
// to the bottom and pops the route once it has animated away.
export default function AiSheet() {
  const { eventId, date } = useLocalSearchParams<{ eventId?: string; date?: string }>();
  return eventId && date ? <RecordSheet eventId={eventId} date={date} /> : <AboutSheet />;
}

function RecordSheet({ eventId, date }: { eventId: string; date: string }) {
  const { occurrence } = useOccurrence(eventId, date);
  const { start } = useSummaryActions();

  const record = async () => {
    if (occurrence) await start(occurrence);
  };

  return (
    <Sheet
      title="Record AI notes"
      text={`Keep this phone near ${occurrence?.event.title ? `“${occurrence.event.title}”` : 'the event'} and Hourglass listens, then writes the notes for you: an overview, decisions and action items. It stops 15 minutes after the event ends, or when you tap Stop.`}
      primary={{ label: 'Start recording', run: record }}
      secondary={{ label: 'Not now' }}
    />
  );
}

function AboutSheet() {
  return (
    <Sheet
      title="AI Event Summaries"
      text="Start AI notes from an event or its reminder. Hourglass listens through your phone’s microphone and turns the event into clean, structured notes, so you can stay present."
      primary={{ label: 'Got it' }}
    />
  );
}

type SheetAction = { label: string; run?: () => void };

function Sheet({ title, text, primary, secondary }: { title: string; text: string; primary: SheetAction; secondary?: SheetAction }) {
  const { colors } = useTheme();
  return (
    <BottomSheet visible modal={false} onClose={() => router.back()}>
      {(close) => (
        <View style={styles.content}>
          <View style={styles.tile}>
            <LinearFill />
            <Sparkle size={32} color="#FFFFFF" weight="fill" />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text variant="paragraph" color="dim" style={styles.text}>
            {text}
          </Text>
          <View style={styles.points}>
            {POINTS.map((point) => (
              <View key={point} style={styles.point}>
                <CheckCircle size={20} color={colors.gold} weight="fill" />
                <Text variant="small" style={styles.pointText}>
                  {point}
                </Text>
              </View>
            ))}
          </View>
          <Touchable
            onPress={() => close(primary.run)}
            rippleColor="rgba(255,255,255,0.2)"
            style={[styles.primary, { backgroundColor: colors.navy }]}>
            <Text style={[styles.primaryText, { color: colors.onNavy }]}>{primary.label}</Text>
          </Touchable>
          {secondary && (
            <Touchable onPress={() => close(secondary.run)} style={styles.later}>
              <Text style={[styles.laterText, { color: colors.dim }]}>{secondary.label}</Text>
            </Touchable>
          )}
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', paddingTop: 16, paddingHorizontal: 26, paddingBottom: 8, gap: 9 },
  tile: { width: 66, height: 66, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 23, letterSpacing: -0.46, paddingTop: 7, textAlign: 'center' },
  text: { textAlign: 'center', lineHeight: 23.2 },
  points: { alignSelf: 'stretch', gap: 9, paddingTop: 11, paddingBottom: 13 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  pointText: { fontFamily: fonts.medium, flex: 1 },
  primary: { alignSelf: 'stretch', alignItems: 'center', padding: 16, borderRadius: radius.button, overflow: 'hidden' },
  primaryText: { fontFamily: fonts.semibold, fontSize: 16 },
  later: { paddingTop: 8, paddingBottom: 6, paddingHorizontal: 6 },
  laterText: { fontFamily: fonts.medium, fontSize: 15 },
});
