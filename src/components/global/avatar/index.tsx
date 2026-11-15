import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/global/text';
import { LinearFill } from '@/components/global/gradient';
import type { User } from '@/services/types';
import { fonts, useTheme } from '@/theme';

function initials(user: User | null) {
  const name = user?.display_name || [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email || '';
  const parts = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '·';
}

// Initials avatar. `ring` adds the navy→gold gradient ring used on the profile card.
function Avatar({ user, size = 46, ring = false }: { user: User | null; size?: number; ring?: boolean }) {
  const { colors } = useTheme();
  const inner = ring ? size - 5 : size;
  const circle = (
    <View
      style={[
        styles.circle,
        { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: colors.navySoft },
        !ring && { borderWidth: 1, borderColor: colors.border },
      ]}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: ring ? 23 : 15, color: colors.navy }}>{initials(user)}</Text>
    </View>
  );
  if (!ring) return circle;
  return (
    <View style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]}>
      <LinearFill tone="ring" />
      {circle}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  ring: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});

export { Avatar, initials };
