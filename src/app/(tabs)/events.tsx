import { router } from 'expo-router';
import { CalendarDots, Plus } from 'phosphor-react-native';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/global/avatar';
import { Button } from '@/components/global/button';
import { Card } from '@/components/global/card';
import { EventRow } from '@/components/events/event-row';
import { UpNextCard } from '@/components/events/up-next-card';
import { Fab } from '@/components/global/fab';
import { useTabBarSpace } from '@/components/global/tab-bar';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { useOccurrences } from '@/hooks/api/events';
import type { Occurrence } from '@/services/types';
import { useSession } from '@/store/session';
import { spacing, useTheme } from '@/theme';

const UPCOMING_ON_HOME = 5;

const openOccurrence = (o: Occurrence) =>
  router.push({ pathname: '/event/[id]', params: { id: o.event.id, date: o.occurrence_date } });

// Home — "Your events" (Figma 413:689): greeting, Up next card, Upcoming list, gold + to create.
export default function EventsScreen() {
  const { colors } = useTheme();
  const { contentBottom } = useTabBarSpace();
  const user = useSession((state) => state.user);
  const { upNext, upcoming, loaded, refreshing, refresh } = useOccurrences();
  const firstName = user?.first_name || user?.display_name?.split(' ')[0];

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: contentBottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.dim} />}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text variant="lead" color="dim">
              {firstName ? `Hello, ${firstName}` : 'Hello'}
            </Text>
            <Text variant="screenTitle" style={styles.title}>
              Your events
            </Text>
          </View>
          <Touchable onPress={() => router.navigate('/profile')} accessibilityLabel="Profile" borderless>
            <Avatar user={user} />
          </Touchable>
        </View>

        <View style={styles.section}>
          {upNext ? (
            <UpNextCard occurrence={upNext} onPress={() => openOccurrence(upNext)} />
          ) : (
            loaded && <EmptyState />
          )}
        </View>

        {upcoming.length > 0 && (
          <>
            <View style={styles.listHeader}>
              <Text variant="sectionTitle">Upcoming</Text>
              <Touchable onPress={() => router.push('/upcoming')} hitSlop={10}>
                <Text variant="small" color="gold" style={styles.seeAll}>
                  See all
                </Text>
              </Touchable>
            </View>
            <View style={styles.list}>
              {upcoming.slice(0, UPCOMING_ON_HOME).map((o) => (
                <EventRow key={`${o.event.id}-${o.occurrence_date}`} occurrence={o} onPress={() => openOccurrence(o)} />
              ))}
            </View>
          </>
        )}
      </ScrollView>
      <Fab icon={Plus} label="New event" onPress={() => router.push('/event/edit')} />
    </SafeAreaView>
  );
}

function EmptyState() {
  const { colors } = useTheme();
  return (
    <Card style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.navySoft }]}>
        <CalendarDots size={26} color={colors.navy} />
      </View>
      <Text variant="cardTitle">No upcoming events</Text>
      <Text variant="small" color="dim" style={styles.emptyText}>
        Add your next meeting and Hourglass will remind you before it starts.
      </Text>
      <Button label="Create an event" onPress={() => router.push('/event/edit')} />
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.screenX,
    paddingTop: 6,
    paddingBottom: 10,
  },
  headerText: { gap: 2 },
  title: { lineHeight: 33.6 },
  section: { paddingHorizontal: spacing.screenX },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.screenX,
    paddingTop: 22,
  },
  seeAll: { fontFamily: 'HankenGrotesk_500Medium' },
  list: { paddingHorizontal: spacing.screenX, paddingTop: 12, gap: spacing.listGap },
  empty: { alignItems: 'center', padding: 24, gap: 10 },
  emptyIcon: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyText: { textAlign: 'center', marginBottom: 6 },
});
