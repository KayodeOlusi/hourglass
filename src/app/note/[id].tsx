import { router, useLocalSearchParams } from 'expo-router';
import { CheckSquare, Link, ListBullets, Microphone, NotePencil, Stop, TextB, TextItalic } from 'phosphor-react-native';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecordingBar } from '@/components/ai/recording-bar';
import { SheetHeader } from '@/components/global/sheet-header';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { AiBanner } from '@/components/notes/ai-banner';
import { useOccurrence } from '@/hooks/api/events';
import { useNote, useNoteAutosave } from '@/hooks/api/notes';
import { useRecording } from '@/hooks/api/summaries';
import type { Note } from '@/services/types';
import { fonts, spacing, type, useTheme } from '@/theme';

// Note editor (Figma 413:1450). While the occurrence is happening it becomes Live notes (413:1225).
// `id` is a note id, or "new" with `eventId` + `date` for the occurrence the note belongs to.
export default function NoteScreen() {
  const { id, eventId, date } = useLocalSearchParams<{ id: string; eventId?: string; date?: string }>();
  const isNew = id === 'new';
  const { note, loaded } = useNote(isNew ? '' : id);

  if (isNew) {
    if (!eventId || !date) return null;
    return <Editor eventId={eventId} date={date} />;
  }
  if (!loaded) return null;
  if (!note) return <Missing />;
  return <Editor note={note} eventId={note.event.id} date={note.occurrence_date} />;
}

type EditorProps = { note?: Note; eventId: string; date: string };

type Selection = { start: number; end: number };

function Editor({ note, eventId, date }: EditorProps) {
  const { colors } = useTheme();
  const { occurrence } = useOccurrence(eventId, date);
  const { change, flush } = useNoteAutosave({ noteId: note?.id, eventId, occurrenceDate: date });
  const recording = useRecording();
  const recordingThis = recording.isFor(eventId, date);
  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const selection = useRef<Selection>({ start: content.length, end: content.length });
  const contentInput = useRef<TextInput>(null);

  const [now] = useState(Date.now); // when the editor opened
  const live = !!occurrence && Date.parse(occurrence.starts_at) <= now && Date.parse(occurrence.ends_at) > now;
  const eventTitle = occurrence?.event.title ?? note?.event.title ?? '';

  const close = async () => {
    await flush();
    router.back();
  };

  const recordWithAi = () => router.push({ pathname: '/ai', params: { eventId, date } });

  const updateTitle = (value: string) => {
    setTitle(value);
    change({ title: value });
  };

  const updateContent = (value: string) => {
    setContent(value);
    change({ content: value });
  };

  // Markdown helpers: wrap the selection (bold/italic) or start the current line with a marker.
  const wrap = (marker: string) => {
    const { start, end } = selection.current;
    updateContent(content.slice(0, start) + marker + content.slice(start, end) + marker + content.slice(end));
    contentInput.current?.focus();
  };

  const prefixLine = (marker: string) => {
    const { start } = selection.current;
    const lineStart = content.lastIndexOf('\n', start - 1) + 1;
    if (content.startsWith(marker, lineStart)) return;
    updateContent(content.slice(0, lineStart) + marker + content.slice(lineStart));
    contentInput.current?.focus();
  };

  const header = live ? (
    <SheetHeader
      bordered
      left={{ label: 'Close', onPress: close }}
      title={
        <View style={styles.liveTitle}>
          <NotePencil size={17} color={colors.gold} />
          <Text variant="emphasis" style={styles.liveLabel}>
            Live notes
          </Text>
          <View style={[styles.liveDot, { backgroundColor: colors.danger }]} />
          <Text style={[styles.liveText, { color: colors.danger }]}>in event</Text>
        </View>
      }
      right={{ label: 'Done', onPress: close }}
    />
  ) : (
    <SheetHeader
      bordered
      left={{ label: 'Close', onPress: close }}
      title={
        <View style={[styles.eventChip, { backgroundColor: colors.navySoft }]}>
          <Link size={13} color={colors.gold} />
          <Text style={[styles.eventChipText, { color: colors.navy }]} numberOfLines={1}>
            {eventTitle}
          </Text>
        </View>
      }
      right={{ label: 'Done', onPress: close }}
    />
  );

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      {header}
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {recordingThis ? (
            <RecordingBar />
          ) : (
            note?.source !== 'ai_summary' && (
              <AiBanner compact title="Summarize with AI" subtitle="Record the event — get notes automatically" onPress={recordWithAi} />
            )
          )}
          <TextInput
            value={title}
            onChangeText={updateTitle}
            placeholder={live ? eventTitle || 'Title' : 'Title'}
            placeholderTextColor={live ? colors.text : colors.dim}
            returnKeyType="next"
            onSubmitEditing={() => contentInput.current?.focus()}
            style={[live ? styles.liveHeading : type.title, styles.titleInput, { color: colors.text }]}
          />
          <TextInput
            ref={contentInput}
            value={content}
            onChangeText={updateContent}
            onSelectionChange={(e) => (selection.current = e.nativeEvent.selection)}
            placeholder={live ? "Jot down what's happening while you're here…" : 'Start writing…'}
            placeholderTextColor={colors.dim}
            multiline
            autoFocus={!note}
            scrollEnabled={false}
            textAlignVertical="top"
            style={[type.editor, styles.body, { color: colors.text }]}
          />
        </ScrollView>

        <View style={[styles.toolbar, { borderTopColor: colors.border, backgroundColor: colors.surface }]}>
          <ToolButton label="Bold" onPress={() => wrap('**')}>
            <TextB size={21} color={colors.text} />
          </ToolButton>
          <ToolButton label="Italic" onPress={() => wrap('_')}>
            <TextItalic size={21} color={colors.text} />
          </ToolButton>
          <ToolButton label="Bulleted list" onPress={() => prefixLine('- ')}>
            <ListBullets size={21} color={colors.text} />
          </ToolButton>
          <ToolButton label="Checklist" onPress={() => prefixLine('- [ ] ')}>
            <CheckSquare size={21} color={colors.text} />
          </ToolButton>
          <View style={styles.flex} />
          <ToolButton label={recordingThis ? 'Stop recording' : 'Record with AI'} onPress={recordingThis ? recording.stop : recordWithAi}>
            {recordingThis ? <Stop size={21} color={colors.danger} weight="fill" /> : <Microphone size={21} color={colors.gold} />}
          </ToolButton>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ToolButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Touchable onPress={onPress} accessibilityLabel={label} borderless hitSlop={8} style={styles.tool}>
      {children}
    </Touchable>
  );
}

function Missing() {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={[styles.screen, styles.missing, { backgroundColor: colors.bg }]}>
      <Text variant="cardTitle">This note was deleted</Text>
      <Touchable onPress={() => router.back()}>
        <Text color="gold">Go back</Text>
      </Touchable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  missing: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  content: { paddingHorizontal: spacing.screenX, paddingVertical: 18, gap: 14, flexGrow: 1 },
  liveTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveLabel: { fontSize: 15 },
  liveDot: { width: 7, height: 7, borderRadius: 3.5, marginLeft: -3 },
  liveText: { fontFamily: fonts.medium, fontSize: 11.5, marginLeft: -3 },
  eventChip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, maxWidth: 200 },
  eventChipText: { fontFamily: fonts.medium, fontSize: 12.5, flexShrink: 1 },
  liveHeading: { fontFamily: fonts.semibold, fontSize: 20 },
  titleInput: { paddingTop: 6, paddingBottom: 0 },
  body: { flexGrow: 1, minHeight: 200, paddingTop: 0 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 22, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1 },
  tool: { padding: 2 },
});
