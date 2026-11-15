import { router } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EventRow } from '@/components/events/event-row';
import { ScreenHeader } from '@/components/global/screen-header';
import { Text } from '@/components/global/text';
import { useOccurrences } from '@/hooks/api/events';
import { spacing, useTheme } from '@/theme';

// "See all": the next 90 days of occurrences.
export default function UpcomingScreen() {
  const { colors } = useTheme();
  const { occurrences, loaded, refreshing, refresh } = useOccurrences({ days: 90, limit: 300 });

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScreenHeader title="Upcoming" />
      <FlatList
        data={occurrences}
        keyExtractor={(o) => `${o.event.id}-${o.occurrence_date}`}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.dim} />}
        ItemSeparatorComponent={() => <View style={{ height: spacing.listGap }} />}
        renderItem={({ item }) => (
          <EventRow
            occurrence={item}
            onPress={() => router.push({ pathname: '/event/[id]', params: { id: item.event.id, date: item.occurrence_date } })}
          />
        )}
        ListEmptyComponent={
          loaded ? (
            <Text variant="small" color="dim" style={styles.empty}>
              Nothing in the next 90 days.
            </Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: spacing.screenX, paddingTop: 8, paddingBottom: 40 },
  empty: { textAlign: 'center', paddingTop: 24 },
});
