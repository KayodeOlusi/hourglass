import { router } from 'expo-router';
import { NotePencil, PencilSimple } from 'phosphor-react-native';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SummaryRow } from '@/components/ai/summary-row';
import { Card } from '@/components/global/card';
import { Fab } from '@/components/global/fab';
import { useTabBarSpace } from '@/components/global/tab-bar';
import { Text } from '@/components/global/text';
import { AiBanner } from '@/components/notes/ai-banner';
import { NoteCard } from '@/components/notes/note-card';
import { useNoteActions, useNotes } from '@/hooks/api/notes';
import { useSummaries } from '@/hooks/api/summaries';
import type { Note } from '@/services/types';
import { spacing, useTheme } from '@/theme';

// Notes (Figma 413:1302): every note, newest first, each tied to an event occurrence.
export default function NotesScreen() {
  const { colors } = useTheme();
  const { contentBottom } = useTabBarSpace();
  const { notes, loadMore, loaded } = useNotes();
  const { deleteNote } = useNoteActions();
  const { summaries } = useSummaries();
  const inFlight = summaries.filter((summary) => summary.status !== 'recording');

  const confirmDelete = (note: Note) =>
    Alert.alert('Delete note?', `"${note.title || 'Untitled note'}" will be deleted on all your devices.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteNote(note.id) },
    ]);

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <FlatList
        data={notes}
        keyExtractor={(note) => note.id}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        contentContainerStyle={{ paddingBottom: contentBottom }}
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <Text variant="screenTitle">Notes</Text>
              <Text variant="lead" color="dim">
                Tied to your events
              </Text>
            </View>
            <View style={styles.banner}>
              {inFlight.length ? (
                inFlight.map((summary) => <SummaryRow key={summary.id} summary={summary} showEvent />)
              ) : (
                <AiBanner
                  title="AI note summaries"
                  subtitle="Let Hourglass listen and write notes for you."
                  onPress={() => router.push('/ai')}
                />
              )}
            </View>
          </>
        }
        ItemSeparatorComponent={() => <View style={{ height: spacing.listGap }} />}
        renderItem={({ item, index }) => (
          <View style={[styles.item, index === 0 && styles.first]}>
            <NoteCard
              note={item}
              onPress={() => router.push({ pathname: '/note/[id]', params: { id: item.id } })}
              onLongPress={() => confirmDelete(item)}
            />
          </View>
        )}
        ListEmptyComponent={loaded ? <EmptyNotes /> : null}
      />
      <Fab icon={PencilSimple} label="New note" onPress={() => router.push('/note/pick')} />
    </SafeAreaView>
  );
}

function EmptyNotes() {
  const { colors } = useTheme();
  return (
    <View style={[styles.item, styles.first]}>
      <Card style={styles.empty}>
        <View style={[styles.emptyIcon, { backgroundColor: colors.navySoft }]}>
          <NotePencil size={26} color={colors.navy} />
        </View>
        <Text variant="cardTitle">No notes yet</Text>
        <Text variant="small" color="dim" style={styles.emptyText}>
          Notes you take during your events show up here.
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: spacing.screenX, paddingTop: 6, paddingBottom: 18, gap: 2 },
  banner: { paddingHorizontal: spacing.screenX, gap: spacing.listGap },
  item: { paddingHorizontal: spacing.screenX },
  first: { paddingTop: 16 },
  empty: { alignItems: 'center', padding: 24, gap: 10 },
  emptyIcon: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyText: { textAlign: 'center' },
});
