import { router } from 'expo-router';
import { BellRinging, CalendarCheck, CheckCircle, ClockCountdown, IconProps, NotePencil } from 'phosphor-react-native';
import { ComponentType } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTabBarSpace } from '@/components/global/tab-bar';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { type ActivityItem, type ActivityKind, useActivity } from '@/hooks/api/activity';
import { formatActivityTime } from '@/lib/format';
import { spacing, useTheme } from '@/theme';

const ICONS: Record<ActivityKind, { icon: ComponentType<IconProps>; tone: 'gold' | 'muted'; weight: IconProps['weight'] }> = {
  starting: { icon: ClockCountdown, tone: 'gold', weight: 'fill' },
  reminder: { icon: BellRinging, tone: 'gold', weight: 'fill' },
  note: { icon: NotePencil, tone: 'gold', weight: 'fill' },
  scheduled: { icon: CalendarCheck, tone: 'muted', weight: 'fill' },
  saved: { icon: CheckCircle, tone: 'muted', weight: 'fill' },
};

// Activity — reminders & updates (Figma 413:1530), built from local data.
export default function ActivityScreen() {
  const { colors } = useTheme();
  const { contentBottom } = useTabBarSpace();
  const { today, earlier, loaded } = useActivity();

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: contentBottom }}>
        <View style={styles.header}>
          <Text variant="screenTitle">Activity</Text>
          <Text variant="lead" color="dim">
            Reminders & updates
          </Text>
        </View>
        {today.length > 0 && <Section title="Today" items={today} first />}
        {earlier.length > 0 && <Section title="Earlier" items={earlier} first={!today.length} />}
        {loaded && !today.length && !earlier.length && (
          <Text variant="small" color="dim" style={styles.empty}>
            Nothing yet. Reminders and note updates for your events will appear here.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, items, first }: { title: string; items: ActivityItem[]; first?: boolean }) {
  return (
    <>
      <Text variant="eyebrow" color="dim" style={[styles.eyebrow, { paddingTop: first ? 14 : 18 }]}>
        {title}
      </Text>
      <View style={styles.list}>
        {items.map((item) => (
          <Row key={item.id} item={item} />
        ))}
      </View>
    </>
  );
}

function Row({ item }: { item: ActivityItem }) {
  const { colors } = useTheme();
  const { icon: Icon, tone, weight } = ICONS[item.kind];
  const open = () =>
    router.push({ pathname: '/event/[id]', params: { id: item.eventId, ...(item.occurrenceDate && { date: item.occurrenceDate }) } });
  return (
    <Touchable onPress={open} style={[styles.row, { borderBottomColor: colors.border }]}>
      <View style={[styles.icon, { backgroundColor: tone === 'gold' ? colors.navySoft : colors.surface2 }]}>
        <Icon size={19} color={tone === 'gold' ? colors.gold : colors.dim} weight={weight} />
      </View>
      <View style={styles.body}>
        <Text variant="rowLabel" style={styles.text}>
          {item.text}
        </Text>
        <Text variant="fine" color="dim">
          {formatActivityTime(item.at)}
        </Text>
      </View>
      {item.unread && <View style={[styles.dot, { backgroundColor: colors.gold }]} />}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: spacing.screenX, paddingTop: 6, paddingBottom: 8, gap: 2 },
  eyebrow: { paddingHorizontal: spacing.screenX, paddingBottom: 4 },
  list: { paddingHorizontal: spacing.screenX },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 13, paddingTop: 14, paddingBottom: 15, borderBottomWidth: 1 },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 3 },
  text: { fontSize: 14.5, lineHeight: 20.3 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  empty: { paddingHorizontal: spacing.screenX, paddingTop: 20 },
});
