import { ClockCountdown, Sparkle, WarningCircle } from 'phosphor-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Card } from '@/components/global/card';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { MAX_SUMMARY_ATTEMPTS, type LocalSummary } from '@/db/summaries';
import { useSummaryActions } from '@/hooks/api/summaries';
import { formatTime } from '@/lib/format';
import { useSyncStore } from '@/store/sync';
import { fonts, useTheme } from '@/theme';

// One AI summary on its way to becoming a note. Recording ones show the RecordingBar instead. The
// spinner only shows while an attempt is running and the app can check on it; between attempts it
// says when the next one is, and offline it says it's waiting for a connection.
function SummaryRow({ summary, showEvent }: { summary: LocalSummary; showEvent?: boolean }) {
  const { colors } = useTheme();
  const { retry, discard } = useSummaryActions();
  const online = useSyncStore((state) => state.online);
  if (summary.status === 'recording') return null;

  const failed = summary.status === 'failed';
  const offline = summary.status === 'processing' && !online;
  const waiting = summary.status === 'waiting' || offline;
  const { title, detail } = offline
    ? { title: 'Waiting for a connection', detail: 'Hourglass will check on your AI notes once you’re back online.' }
    : describe(summary);

  return (
    <Card tone="soft" style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: failed || waiting ? colors.surface : colors.gold }]}>
          {failed ? (
            <WarningCircle size={18} color={colors.danger} />
          ) : waiting ? (
            <ClockCountdown size={18} color={colors.dim} />
          ) : (
            <Sparkle size={16} color="#FFFFFF" weight="fill" />
          )}
        </View>
        <View style={styles.text}>
          {showEvent && !!summary.event_title && (
            <Text variant="captionMedium" color="gold" numberOfLines={1}>
              {summary.event_title}
            </Text>
          )}
          <Text variant="rowTitle">{title}</Text>
          <Text variant="caption" color="dim">
            {detail}
          </Text>
        </View>
        {summary.status === 'processing' && !offline && <ActivityIndicator size="small" color={colors.gold} />}
      </View>
      {failed && (
        <View style={styles.actions}>
          {summary.has_transcript && (
            <Touchable onPress={() => retry(summary.id)} style={[styles.action, { backgroundColor: colors.navy }]}>
              <Text style={[styles.actionText, { color: colors.onNavy }]}>Try again</Text>
            </Touchable>
          )}
          <Touchable onPress={() => discard(summary.id)} style={[styles.action, { borderColor: colors.border, borderWidth: 1 }]}>
            <Text style={[styles.actionText, { color: colors.text }]}>Discard</Text>
          </Touchable>
        </View>
      )}
    </Card>
  );
}

function describe(summary: LocalSummary) {
  switch (summary.status) {
    case 'queued':
      return {
        title: 'AI notes waiting to send',
        detail: summary.attempts > 0 && summary.error ? summary.error : "They'll be written once you're online.",
      };
    case 'processing':
      return {
        title: 'Writing your AI notes…',
        detail: summary.attempts > 1 ? 'Trying again. This usually takes a minute or two.' : 'This usually takes a minute or two.',
      };
    case 'waiting':
      return {
        title: "Couldn't get your AI notes yet",
        detail: summary.next_attempt_at
          ? `Hourglass will try again at ${formatTime(summary.next_attempt_at)}.`
          : 'Hourglass will try again soon.',
      };
    case 'completed':
      return { title: 'AI notes ready', detail: 'Bringing them to this device…' };
    default:
      return {
        title: "Couldn't write AI notes",
        detail:
          summary.attempts >= MAX_SUMMARY_ATTEMPTS
            ? "Hourglass couldn't get them this time. Try again when you're ready."
            : (summary.error ?? 'Something went wrong.'),
      };
  }
}

const styles = StyleSheet.create({
  card: { padding: 15, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', gap: 9, paddingLeft: 44 },
  action: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, overflow: 'hidden' },
  actionText: { fontFamily: fonts.semibold, fontSize: 13 },
});

export { SummaryRow };
