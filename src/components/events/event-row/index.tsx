import { CaretRight, Clock, VideoCamera } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/global/card';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { formatDayNumber, formatMonthShort, formatTime } from '@/lib/format';
import { platformLabel } from '@/lib/links';
import type { Occurrence } from '@/services/types';
import { fonts, useTheme } from '@/theme';

// One upcoming occurrence: date badge, title, time + platform, chevron (Figma 413:754).
function EventRow({ occurrence, onPress }: { occurrence: Occurrence; onPress: () => void }) {
  const { colors } = useTheme();
  const { event } = occurrence;
  return (
    <Card>
      <Touchable onPress={onPress} style={styles.row} accessibilityLabel={`${event.title} at ${formatTime(occurrence.starts_at)}`}>
        <View style={[styles.badge, { backgroundColor: colors.navySoft }]}>
          <Text style={[styles.month, { color: colors.navy }]}>{formatMonthShort(occurrence.starts_at)}</Text>
          <Text style={[styles.day, { color: colors.navy }]}>{formatDayNumber(occurrence.starts_at)}</Text>
        </View>
        <View style={styles.body}>
          <Text variant="itemTitle" numberOfLines={1}>
            {event.title}
          </Text>
          <View style={styles.meta}>
            <View style={styles.metaItem}>
              <Clock size={14} color={colors.dim} />
              <Text variant="meta" color="dim">
                {formatTime(occurrence.starts_at)}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <VideoCamera size={14} color={colors.dim} />
              <Text variant="meta" color="dim">
                {platformLabel(event.link_platform)}
              </Text>
            </View>
          </View>
        </View>
        <CaretRight size={17} color={colors.dim} />
      </Touchable>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 15, padding: 14 },
  badge: { width: 54, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  month: { fontFamily: fonts.semibold, fontSize: 11 },
  day: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 22 },
  body: { flex: 1, gap: 5 },
  meta: { flexDirection: 'row', gap: 13 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});

export { EventRow };
