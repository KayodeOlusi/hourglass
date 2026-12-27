import { router, useLocalSearchParams } from 'expo-router';
import { Bell, CalendarDots, Clock, ClockCountdown, Link, Repeat } from 'phosphor-react-native';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/global/card';
import { DateTimeField } from '@/components/global/date-time-field';
import { IconButton } from '@/components/global/icon-button';
import { type Option, OptionSheet } from '@/components/global/option-sheet';
import { SheetHeader } from '@/components/global/sheet-header';
import { Text } from '@/components/global/text';
import { Toggle } from '@/components/global/toggle';
import { Touchable } from '@/components/global/touchable';
import { useEvent, useEventActions } from '@/hooks/api/events';
import { useSettings } from '@/hooks/api/user';
import { dayOffset, formatDuration, formatLeadTime } from '@/lib/format';
import type { Event, UserSettings } from '@/services/types';
import { fonts, radius, spacing, type, useTheme } from '@/theme';

const DURATIONS: Option<number>[] = [15, 30, 45, 60, 90, 120].map((value) => ({ value, label: formatDuration(value) }));
const LEAD_TIMES: Option<number>[] = [0, 5, 10, 15, 30, 60, 120, 1440].map((value) => ({ value, label: formatLeadTime(value) }));
const REPEATS: Option<string | null>[] = [
  { label: 'Never', value: null },
  { label: 'Every day', value: 'FREQ=DAILY' },
  { label: 'Every weekday', value: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' },
  { label: 'Every week', value: 'FREQ=WEEKLY' },
  { label: 'Every month', value: 'FREQ=MONTHLY' },
];

// The next half hour from now: the default start.
function nextSlot() {
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return d;
}

// Adds https:// when the scheme is missing; null when it still isn't a usable link.
function normalizeLink(input: string) {
  const text = input.trim();
  if (!text) return '';
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    return url.hostname.includes('.') ? withScheme : null;
  } catch {
    return null;
  }
}

type Sheet = 'duration' | 'lead' | 'repeat' | null;

// Create event (Figma 413:1027); with ?id= it edits that event (whole series). Waits for the event
// (when editing) and the user's settings (defaults), then shows the form filled in.
export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { event, loaded } = useEvent(id ?? '');
  const { settings } = useSettings();
  if (!settings || (id && !loaded)) return null;
  if (id && !event) return null;
  return <EventForm event={id ? event : null} settings={settings} />;
}

function EventForm({ event, settings }: { event: Event | null; settings: UserSettings }) {
  const { colors } = useTheme();
  const { createEvent, updateEvent, deleteEvent } = useEventActions();
  const editing = Boolean(event);
  const id = event?.id;

  const [title, setTitle] = useState(event?.title ?? '');
  const [start, setStart] = useState(() => (event ? new Date(event.start_time) : nextSlot()));
  const [duration, setDuration] = useState(event?.duration_minutes ?? settings.default_event_duration_minutes);
  const [link, setLink] = useState(event?.event_link ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [remind, setRemind] = useState(event ? event.reminder_minutes !== null : true);
  const [lead, setLead] = useState(event?.reminder_minutes ?? settings.default_reminder_minutes);
  const [repeat, setRepeat] = useState<string | null>(event?.recurrence_rule ?? null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [saving, setSaving] = useState(false);

  const setDay = (daysFromToday: number) => {
    const next = new Date(start);
    const today = new Date();
    next.setFullYear(today.getFullYear(), today.getMonth(), today.getDate() + daysFromToday);
    setStart(next);
  };

  const setDate = (date: Date) => {
    const next = new Date(start);
    next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
    setStart(next);
  };

  const setTime = (time: Date) => {
    const next = new Date(start);
    next.setHours(time.getHours(), time.getMinutes(), 0, 0);
    setStart(next);
  };

  const save = async () => {
    if (!title.trim()) return Alert.alert('Add a title', 'Give your event a name so you can find it later.');
    const eventLink = normalizeLink(link);
    if (eventLink === null) return Alert.alert('Check the link', "That meeting link doesn't look right.");
    setSaving(true);
    const body = {
      title: title.trim(),
      start_time: start.toISOString(),
      duration_minutes: duration,
      event_link: eventLink || null,
      description: description.trim() || null,
      recurrence_rule: repeat,
      reminder_minutes: remind ? lead : null,
    };
    const saved = editing ? await updateEvent(id!, body) : await createEvent(body);
    setSaving(false);
    if (saved) router.back();
  };

  const confirmDelete = () =>
    Alert.alert('Delete event?', `"${title || 'This event'}" and its notes will be deleted on all your devices.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteEvent(id!);
          router.dismissTo('/events');
        },
      },
    ]);

  const offset = dayOffset(start);
  const repeatLabel = REPEATS.find((option) => option.value === repeat)?.label ?? 'Custom';

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <SheetHeader
        left={{ label: 'Cancel', onPress: () => router.back() }}
        title={editing ? 'Edit event' : 'New event'}
        right={{ label: 'Save', onPress: save, disabled: saving }}
      />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Event title"
            placeholderTextColor={colors.dim}
            autoFocus={!editing}
            returnKeyType="done"
            style={[type.title, styles.title, { color: colors.text, borderBottomColor: colors.border }]}
          />

          <View style={styles.quick}>
            <Chip label="Today" active={offset === 0} onPress={() => setDay(0)} />
            <Chip label="Tomorrow" active={offset === 1} onPress={() => setDay(1)} />
            <View style={styles.quickIcons}>
              <IconButton icon={ClockCountdown} label={`Duration, ${formatDuration(duration)}`} variant="outline" size={42} iconSize={19} onPress={() => setSheet('duration')} />
              <IconButton icon={Bell} label={`Reminder, ${remind ? formatLeadTime(lead) : 'off'}`} variant="outline" size={42} iconSize={19} onPress={() => setSheet('lead')} />
            </View>
          </View>

          <Card>
            <DateTimeField icon={CalendarDots} label="Date" mode="date" value={start} onChange={setDate} bordered />
            <DateTimeField icon={Clock} label="Starts" mode="time" value={start} onChange={setTime} bordered />
            <Row icon={ClockCountdown} label="Duration" value={formatDuration(duration)} onPress={() => setSheet('duration')} />
            <Row icon={Repeat} label="Repeat" value={repeatLabel} onPress={() => setSheet('repeat')} />
            <View style={styles.linkRow}>
              <Link size={19} color={colors.gold} />
              <TextInput
                value={link}
                onChangeText={setLink}
                placeholder="Add meeting link (optional)"
                placeholderTextColor={colors.dim}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={[type.rowLabel, styles.flex, styles.linkInput, { color: colors.text }]}
              />
            </View>
          </Card>

          <Card style={styles.descriptionCard}>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Add notes or a description…"
              placeholderTextColor={colors.dim}
              multiline
              textAlignVertical="top"
              style={[type.lead, styles.description, { color: colors.text }]}
            />
          </Card>

          <Card style={styles.remind}>
            <Bell size={19} color={colors.gold} />
            <View style={styles.flex}>
              <Text variant="rowLabel">Remind me</Text>
              <Text variant="fine" color="dim">
                {!remind ? 'Get a push before it starts' : lead === 0 ? 'Get a push when it starts' : `Get a push ${formatLeadTime(lead)} it starts`}
              </Text>
            </View>
            <Toggle value={remind} onChange={setRemind} label="Remind me" />
          </Card>

          <Touchable onPress={save} disabled={saving} rippleColor="rgba(255,255,255,0.2)" style={[styles.primary, { backgroundColor: colors.navy }]}>
            <Text style={[styles.primaryText, { color: colors.onNavy }]}>{editing ? 'Save changes' : 'Create event'}</Text>
          </Touchable>

          {editing && (
            <Touchable onPress={confirmDelete} style={styles.delete}>
              <Text style={[styles.deleteText, { color: colors.danger }]}>Delete event</Text>
            </Touchable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <OptionSheet visible={sheet === 'duration'} title="Duration" options={DURATIONS} selected={duration} onSelect={setDuration} onClose={() => setSheet(null)} />
      <OptionSheet
        visible={sheet === 'lead'}
        title="Remind me"
        options={LEAD_TIMES}
        selected={lead}
        onSelect={(value) => {
          setLead(value);
          setRemind(true);
        }}
        onClose={() => setSheet(null)}
      />
      <OptionSheet visible={sheet === 'repeat'} title="Repeat" options={REPEATS} selected={repeat} onSelect={setRepeat} onClose={() => setSheet(null)} />
    </SafeAreaView>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Touchable
      onPress={onPress}
      accessibilityState={{ selected: active }}
      style={[styles.chip, active ? { backgroundColor: colors.navy, borderColor: colors.navy } : { borderColor: colors.border }]}>
      <Text style={[styles.chipText, { color: active ? colors.onNavy : colors.text }]}>{label}</Text>
    </Touchable>
  );
}

function Row({ icon: Icon, label, value, onPress }: { icon: typeof Clock; label: string; value: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Touchable onPress={onPress} style={[styles.row, { borderBottomColor: colors.border }]}>
      <Icon size={19} color={colors.gold} />
      <Text variant="rowLabel" style={styles.flex}>
        {label}
      </Text>
      <Text variant="rowLabel" color="dim">
        {value}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.screenX, paddingBottom: 32, gap: 16 },
  title: { paddingVertical: 8, borderBottomWidth: 1, marginTop: 6 },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  quickIcons: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  chip: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 999, borderWidth: 1 },
  chipText: { fontFamily: fonts.semibold, fontSize: 14.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 15, paddingBottom: 16, borderBottomWidth: 1 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  // The input sets the row's height: with the row's padding instead, iOS sized it to the font's
  // metrics and clipped the bottom of the text.
  linkInput: { height: 52, paddingVertical: 0 },
  descriptionCard: { minHeight: 90 },
  description: { minHeight: 88, padding: 16, paddingTop: 16 },
  remind: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 17, paddingVertical: 16 },
  primary: { alignItems: 'center', padding: 17, borderRadius: radius.button, overflow: 'hidden' },
  primaryText: { fontFamily: fonts.semibold, fontSize: 16 },
  delete: { alignItems: 'center', paddingVertical: 8 },
  deleteText: { fontFamily: fonts.medium, fontSize: 15 },
});
