import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EventRow } from '@/components/events/event-row';
import { SheetHeader } from '@/components/global/sheet-header';
import { Text } from '@/components/global/text';
import { useOccurrences } from '@/hooks/api/events';
import { spacing, useTheme } from '@/theme';

// New note: notes belong to an event occurrence, so pick one from the last two weeks or the next two,
// nearest to now first.
export default function PickOccurrenceScreen() {
  const { colors } = useTheme();
  const { occurrences, loaded } = useOccurrences({ pastDays: 14, days: 14, limit: 200 });
  const [now] = useState(Date.now);
  const sorted = [...occurrences].sort(
    (a, b) => Math.abs(Date.parse(a.starts_at) - now) - Math.abs(Date.parse(b.starts_at) - now),
  );

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <SheetHeader left={{ label: 'Cancel', onPress: () => router.back() }} title="Notes for…" />
      <FlatList
        data={sorted}
        keyExtractor={(o) => `${o.event.id}-${o.occurrence_date}`}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: spacing.listGap }} />}
        renderItem={({ item }) => (
          <EventRow
            occurrence={item}
            onPress={() =>
              router.replace({ pathname: '/note/[id]', params: { id: 'new', eventId: item.event.id, date: item.occurrence_date } })
            }
          />
        )}
        ListEmptyComponent={
          loaded ? (
            <Text variant="small" color="dim" style={styles.empty}>
              No events in the last or next two weeks. Create an event first, then add notes to it.
            </Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { paddingHorizontal: spacing.screenX, paddingBottom: 24 },
  empty: { textAlign: 'center', paddingTop: 24 },
});
