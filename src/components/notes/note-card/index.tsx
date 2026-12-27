import { Clock, Link, Sparkle } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/global/card';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { formatStamp } from '@/lib/format';
import type { Note } from '@/services/types';
import { useTheme } from '@/theme';

// Notes list card: event, title, preview, time + word count (Figma 413:1332).
function NoteCard({ note, onPress, onLongPress }: { note: Note; onPress: () => void; onLongPress?: () => void }) {
  const { colors } = useTheme();
  const preview = note.content.replace(/[*_#>`]|- \[[ x]\] |^- /gm, '').trim();
  return (
    <Card>
      <Touchable onPress={onPress} onLongPress={onLongPress} delayLongPress={350} style={styles.card}>
        <View style={styles.event}>
          <Link size={13} color={colors.gold} />
          <Text variant="label" color="gold" style={styles.eventText} numberOfLines={1}>
            {note.event.title || 'Event'}
          </Text>
        </View>
        <Text variant="cardTitle" numberOfLines={1} style={styles.title}>
          {note.title || 'Untitled note'}
        </Text>
        {!!preview && (
          <Text variant="preview" color="dim" numberOfLines={3}>
            {preview}
          </Text>
        )}
        <View style={styles.footer}>
          <View style={styles.footerItem}>
            <Clock size={13} color={colors.dim} />
            <Text variant="captionMedium" color="dim">
              {formatStamp(note.updated_at)}
            </Text>
          </View>
          <Text variant="captionMedium" color="dim">
            {note.word_count} {note.word_count === 1 ? 'word' : 'words'}
          </Text>
          {note.source === 'ai_summary' && (
            <View style={styles.footerItem}>
              <Sparkle size={13} color={colors.gold} weight="fill" />
              <Text variant="captionMedium" color="gold">
                AI summary
              </Text>
            </View>
          )}
        </View>
      </Touchable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 17, gap: 4.5 },
  event: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  eventText: { fontSize: 12.5, flexShrink: 1 },
  title: { paddingTop: 4.5 },
  footer: { flexDirection: 'row', gap: 12, paddingTop: 7.5 },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});

export { NoteCard };
