import { router } from 'expo-router';
import { ArrowRight, Bell, CalendarDots, CaretRight, IconProps, ShieldCheck, Sparkle } from 'phosphor-react-native';
import { ComponentType, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/global/avatar';
import { Card } from '@/components/global/card';
import { LinearFill } from '@/components/global/gradient';
import { OptionSheet } from '@/components/global/option-sheet';
import { useTabBarSpace } from '@/components/global/tab-bar';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { useReminderPermission } from '@/hooks/api/reminders';
import { useProfile, useSettings, useStats } from '@/hooks/api/user';
import { formatLeadShort, formatLeadTime } from '@/lib/format';
import { fonts, radius, spacing, useTheme } from '@/theme';

const REMINDER_OPTIONS = [0, 5, 10, 15, 30, 60, 120, 1440].map((value) => ({ value, label: formatLeadTime(value) }));

// Profile & settings (Figma 413:1659).
export default function ProfileScreen() {
  const { colors } = useTheme();
  const { contentBottom } = useTabBarSpace();
  const { user } = useProfile();
  const { stats } = useStats();
  const { settings, updateSettings } = useSettings();
  const notifications = useReminderPermission();
  const [reminderSheet, setReminderSheet] = useState(false);
  const name = user?.display_name || [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Your profile';

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: contentBottom }}>
        <Text variant="screenTitle" style={styles.title}>
          Profile
        </Text>

        <View style={styles.section}>
          <Card>
            <Touchable onPress={() => router.push('/account/edit')} style={styles.profile}>
              <Avatar user={user} size={62} ring />
              <View style={styles.flex}>
                <Text variant="sectionTitle" style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                {!!user?.email && (
                  <Text variant="meta" color="dim" numberOfLines={1}>
                    {user.email}
                  </Text>
                )}
              </View>
              <CaretRight size={17} color={colors.dim} />
            </Touchable>
          </Card>

          <View style={styles.stats}>
            <Stat value={stats?.events} label="Events" />
            <Stat value={stats?.this_week} label="This week" />
            <Stat value={stats?.notes} label="Notes" />
          </View>
        </View>

        <Text variant="eyebrow" color="dim" style={styles.eyebrow}>
          AI notes
        </Text>
        <View style={styles.section}>
          <View style={styles.aiCard}>
            <LinearFill tone="aiCard" />
            <View style={styles.aiTitle}>
              <Sparkle size={20} color={colors.gold} weight="fill" />
              <Text variant="cardTitle" style={styles.white}>
                AI Event Summaries
              </Text>
            </View>
            <Text variant="preview" style={styles.aiText}>
              Record AI notes for an event, and Hourglass turns what it hears into ready-made notes.
            </Text>
            <Touchable onPress={() => router.push('/ai')} style={[styles.aiButton, { backgroundColor: colors.gold }]}>
              <Text style={styles.aiButtonText}>How it works</Text>
              <ArrowRight size={13} color="#FFFFFF" weight="bold" />
            </Touchable>
          </View>
        </View>

        <Text variant="eyebrow" color="dim" style={styles.eyebrow}>
          Settings
        </Text>
        <View style={styles.section}>
          <Card>
            <SettingRow
              icon={Bell}
              label="Notifications"
              value={notifications.granted === null ? undefined : notifications.granted ? 'On' : 'Off'}
              onPress={notifications.enable}
            />
            <SettingRow
              icon={CalendarDots}
              label="Default reminder time"
              value={settings ? formatLeadShort(settings.default_reminder_minutes) : undefined}
              onPress={() => setReminderSheet(true)}
            />
            <SettingRow icon={ShieldCheck} label="Privacy & security" onPress={() => router.push('/account/privacy')} last />
          </Card>
        </View>
      </ScrollView>

      <OptionSheet
        visible={reminderSheet}
        title="Default reminder time"
        options={REMINDER_OPTIONS}
        selected={settings?.default_reminder_minutes ?? 10}
        onSelect={(value) => updateSettings({ default_reminder_minutes: value })}
        onClose={() => setReminderSheet(false)}
      />
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value?: number; label: string }) {
  return (
    <Card style={styles.stat}>
      <Text variant="stat" color="navy">
        {value ?? '–'}
      </Text>
      <Text variant="caption" color="dim">
        {label}
      </Text>
    </Card>
  );
}

type SettingRowProps = { icon: ComponentType<IconProps>; label: string; value?: string; onPress: () => void; last?: boolean };

function SettingRow({ icon: Icon, label, value, onPress, last }: SettingRowProps) {
  const { colors } = useTheme();
  return (
    <Touchable onPress={onPress} style={[styles.setting, !last && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
      <View style={[styles.settingIcon, { backgroundColor: colors.navySoft }]}>
        <Icon size={17} color={colors.navy} />
      </View>
      <Text variant="rowLabel" style={styles.flex}>
        {label}
      </Text>
      {!!value && (
        <Text variant="meta" color="dim">
          {value}
        </Text>
      )}
      <CaretRight size={15} color={colors.dim} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  title: { paddingHorizontal: spacing.screenX, paddingTop: 6, paddingBottom: 8 },
  section: { paddingHorizontal: spacing.screenX, paddingTop: 6, gap: spacing.listGap },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 15, padding: 17 },
  name: { fontFamily: fonts.semibold },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', padding: 16, gap: 1 },
  eyebrow: { paddingHorizontal: spacing.screenX, paddingTop: 20, paddingBottom: 0 },
  aiCard: { borderRadius: radius.card, overflow: 'hidden', padding: 18, gap: 7 },
  aiTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  white: { color: '#FFFFFF' },
  aiText: { color: 'rgba(255,255,255,0.82)', lineHeight: 20.25, paddingBottom: 6 },
  aiButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    overflow: 'hidden',
  },
  aiButtonText: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#FFFFFF' },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 14 },
  settingIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
