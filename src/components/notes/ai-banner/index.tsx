import { CaretRight, Sparkle } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { LinearFill } from '@/components/global/gradient';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { fonts, radius, useTheme } from '@/theme';

type AiBannerProps = {
  title: string;
  subtitle: string;
  onPress: () => void;
  compact?: boolean; // the editor's dashed variant (Figma 413:1468) vs the notes list card (413:1313)
};

// "AI note summaries · SOON" teaser; opens the AI sheet.
function AiBanner({ title, subtitle, onPress, compact }: AiBannerProps) {
  const { colors } = useTheme();
  const tile = compact ? 34 : 38;
  return (
    <Touchable
      onPress={onPress}
      style={[
        styles.banner,
        { backgroundColor: colors.navySoft, borderColor: compact ? colors.goldSoft : colors.border },
        compact ? styles.compact : styles.regular,
      ]}>
      <View style={[styles.tile, { width: tile, height: tile, borderRadius: compact ? 11 : 12 }]}>
        <LinearFill />
        <Sparkle size={compact ? 17 : 19} color="#FFFFFF" weight="fill" />
      </View>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: compact ? 14 : 14.5, color: colors.text }}>{title}</Text>
          {!compact && <SoonBadge />}
        </View>
        <Text style={{ fontFamily: fonts.regular, fontSize: compact ? 12 : 13, color: colors.dim }}>{subtitle}</Text>
      </View>
      {compact ? <SoonBadge /> : <CaretRight size={16} color={colors.gold} />}
    </Touchable>
  );
}

function SoonBadge() {
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: colors.gold }]}>
      <Text variant="badge" style={{ color: '#FFFFFF' }}>
        SOON
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.card },
  regular: { gap: 13, paddingHorizontal: 17, paddingVertical: 16 },
  compact: { gap: 11, paddingHorizontal: 16, paddingVertical: 14, borderStyle: 'dashed' },
  tile: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
});

export { AiBanner };
