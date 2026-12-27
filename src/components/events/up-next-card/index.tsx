import { Clock, VideoCamera } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { HeroGradient } from '@/components/global/gradient';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { useNow } from '@/hooks/clock';
import { formatTime, formatUntil } from '@/lib/format';
import { platformLabel } from '@/lib/links';
import type { Occurrence } from '@/services/types';
import { colors as palette, fonts, radius } from '@/theme';

// "Up next" hero card on Home (Figma 413:707).
function UpNextCard({ occurrence, onPress }: { occurrence: Occurrence; onPress: () => void }) {
  const { event } = occurrence;
  const now = useNow(1000); // the countdown ticks; only this card re-renders
  return (
    <Touchable onPress={onPress} rippleColor="rgba(255,255,255,0.15)" style={styles.card} accessibilityLabel={`Up next: ${event.title}`}>
      <HeroGradient />
      <View style={styles.content}>
        <View style={styles.pill}>
          <View style={[styles.dot, { backgroundColor: palette.light.goldSoft }]} />
          <Text style={styles.pillText}>Up next · {formatUntil(occurrence.starts_at, occurrence.ends_at, new Date(now))}</Text>
        </View>
        <View style={styles.bottom}>
          <Text variant="title" style={styles.title} numberOfLines={2}>
            {event.title}
          </Text>
          <View style={styles.meta}>
            <View style={styles.metaItem}>
              <Clock size={16} color="#FFFFFF" />
              <Text style={styles.metaText}>{formatTime(occurrence.starts_at)}</Text>
            </View>
            <View style={styles.metaItem}>
              <VideoCamera size={16} color="#FFFFFF" />
              <Text style={styles.metaText}>{platformLabel(event.link_platform)}</Text>
            </View>
          </View>
        </View>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  card: { height: 208, borderRadius: radius.card, overflow: 'hidden' },
  content: { flex: 1, padding: 20, paddingTop: 28, justifyContent: 'space-between' },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  pillText: { fontFamily: fonts.semibold, fontSize: 12, color: '#FFFFFF' },
  bottom: { gap: 12 },
  title: { color: '#FFFFFF' },
  meta: { flexDirection: 'row', gap: 16, opacity: 0.95 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontFamily: fonts.medium, fontSize: 14, color: '#FFFFFF' },
});

export { UpNextCard };
