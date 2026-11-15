import { ArrowsClockwise, IconProps, SignOut, Trash } from 'phosphor-react-native';
import { ComponentType } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/global/card';
import { ScreenHeader } from '@/components/global/screen-header';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { useAuth } from '@/hooks/api/auth';
import { useSync } from '@/hooks/api/shared';
import { useProfile } from '@/hooks/api/user';
import { formatStamp } from '@/lib/format';
import { spacing, useTheme } from '@/theme';

// Privacy & security: sync status, sign out, delete account.
export default function PrivacyScreen() {
  const { colors } = useTheme();
  const { logout } = useAuth();
  const { deleteAccount } = useProfile();
  const { online, syncing, lastSyncedAt, pending, failed, refresh, retryFailed } = useSync();

  const unsynced = pending + failed;
  const unsyncedWarning = unsynced
    ? `\n\n${unsynced} change${unsynced === 1 ? " hasn't" : "s haven't"} synced yet and will be lost.`
    : '';

  const confirmLogout = (everywhere: boolean) =>
    Alert.alert(
      everywhere ? 'Sign out of all devices?' : 'Sign out?',
      `Your events and notes stay in your account.${unsyncedWarning}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => logout(everywhere) },
      ],
    );

  const confirmDelete = () =>
    Alert.alert('Delete your account?', "Your account, events and notes will be deleted. This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: () => deleteAccount() },
    ]);

  const status = !online
    ? 'Offline — changes are saved on this phone'
    : syncing
      ? 'Syncing…'
      : lastSyncedAt
        ? `Last synced ${formatStamp(lastSyncedAt).replace('Today · ', 'at ')}`
        : 'Not synced yet';

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScreenHeader title="Privacy & security" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="eyebrow" color="dim">
          Sync
        </Text>
        <Card>
          <Row icon={ArrowsClockwise} label="Sync now" detail={status} onPress={refresh} />
          {failed > 0 && (
            <Row
              icon={ArrowsClockwise}
              label={`Retry ${failed} failed change${failed === 1 ? '' : 's'}`}
              detail="These will also retry on their own"
              onPress={retryFailed}
              tone="danger"
              top
            />
          )}
        </Card>

        <Text variant="eyebrow" color="dim" style={styles.eyebrow}>
          Account
        </Text>
        <Card>
          <Row icon={SignOut} label="Sign out" onPress={() => confirmLogout(false)} />
          <Row icon={SignOut} label="Sign out of all devices" onPress={() => confirmLogout(true)} top />
          <Row icon={Trash} label="Delete account" onPress={confirmDelete} tone="danger" top />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

type RowProps = {
  icon: ComponentType<IconProps>;
  label: string;
  detail?: string;
  onPress: () => void;
  tone?: 'danger';
  top?: boolean;
};

function Row({ icon: Icon, label, detail, onPress, tone, top }: RowProps) {
  const { colors } = useTheme();
  const color = tone === 'danger' ? colors.danger : colors.navy;
  return (
    <Touchable onPress={onPress} style={[styles.row, top && { borderTopWidth: 1, borderTopColor: colors.border }]}>
      <View style={[styles.icon, { backgroundColor: colors.navySoft }]}>
        <Icon size={17} color={color} />
      </View>
      <View style={styles.flex}>
        <Text variant="rowLabel" style={tone === 'danger' && { color: colors.danger }}>
          {label}
        </Text>
        {!!detail && (
          <Text variant="fine" color="dim">
            {detail}
          </Text>
        )}
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.screenX, paddingTop: 8, paddingBottom: 40, gap: 8 },
  eyebrow: { paddingTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 14 },
  icon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
