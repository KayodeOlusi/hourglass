import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/global/avatar';
import { Card } from '@/components/global/card';
import { ScreenHeader } from '@/components/global/screen-header';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { useProfile } from '@/hooks/api/user';
import { fonts, radius, spacing, type, useTheme } from '@/theme';

// Edit name. Profile changes go straight to the server, so they need a connection.
export default function EditProfileScreen() {
  const { colors } = useTheme();
  const { user, updateProfile, pending } = useProfile();
  const [firstName, setFirstName] = useState(user?.first_name ?? '');
  const [lastName, setLastName] = useState(user?.last_name ?? '');

  const save = async () => {
    const ok = await updateProfile({ first_name: firstName.trim() || null, last_name: lastName.trim() || null });
    if (ok) router.back();
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScreenHeader title="Your profile" />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.avatar}>
            <Avatar user={user} size={78} ring />
            {!!user?.email && (
              <Text variant="meta" color="dim">
                {user.email}
              </Text>
            )}
          </View>
          <Card>
            <Field label="First name" value={firstName} onChange={setFirstName} bordered />
            <Field label="Last name" value={lastName} onChange={setLastName} />
          </Card>
          <Touchable
            onPress={save}
            disabled={pending !== null}
            rippleColor="rgba(255,255,255,0.2)"
            style={[styles.primary, { backgroundColor: colors.navy, opacity: pending ? 0.6 : 1 }]}>
            <Text style={[styles.primaryText, { color: colors.onNavy }]}>{pending === 'update' ? 'Saving…' : 'Save'}</Text>
          </Touchable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ label, value, onChange, bordered }: { label: string; value: string; onChange: (v: string) => void; bordered?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.field, bordered && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
      <Text variant="caption" color="dim">
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={colors.dim}
        autoCapitalize="words"
        style={[type.rowLabel, styles.input, { color: colors.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screenX, paddingBottom: 32, gap: 16 },
  avatar: { alignItems: 'center', gap: 10, paddingVertical: 12 },
  field: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 14 : 4, gap: 4 },
  input: { paddingVertical: Platform.OS === 'ios' ? 2 : 4 },
  primary: { alignItems: 'center', padding: 17, borderRadius: radius.button, overflow: 'hidden' },
  primaryText: { fontFamily: fonts.semibold, fontSize: 16 },
});
