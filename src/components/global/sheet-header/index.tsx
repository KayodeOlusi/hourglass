import { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { fonts, spacing, useTheme } from '@/theme';

type SheetHeaderProps = {
  left: { label: string; onPress: () => void };
  right?: { label: string; onPress: () => void; disabled?: boolean };
  title?: ReactNode; // text, or a custom node (the note editor's event chip)
  bordered?: boolean;
};

// iOS shows modals as swipe-down sheets, so it gets the design's grabber. Android shows them full screen.
const SHOW_GRABBER = Platform.OS === 'ios';

// Modal header: Cancel/Close on the left (dim), title in the middle, gold action on the right. The
// side slots are equal width so the title stays centered whatever the labels are.
function SheetHeader({ left, right, title, bordered }: SheetHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={bordered && { borderBottomWidth: 1, borderBottomColor: colors.border }}>
      {SHOW_GRABBER && (
        <View style={styles.grabberArea}>
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
        </View>
      )}
      <View style={styles.header}>
        <View style={styles.side}>
          <Touchable onPress={left.onPress} hitSlop={12} style={styles.action}>
            <Text style={[styles.left, { color: colors.dim }]}>{left.label}</Text>
          </Touchable>
        </View>
        <View style={styles.title}>{typeof title === 'string' ? <Text variant="cardTitle">{title}</Text> : title}</View>
        <View style={[styles.side, styles.rightSide]}>
          {right && (
            <Touchable onPress={right.onPress} disabled={right.disabled} hitSlop={12} style={styles.action}>
              <Text style={[styles.right, { color: colors.gold, opacity: right.disabled ? 0.4 : 1 }]}>{right.label}</Text>
            </Touchable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grabberArea: { alignItems: 'center', paddingTop: 8 },
  grabber: { width: 38, height: 5, borderRadius: 999 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.screenX,
    paddingTop: SHOW_GRABBER ? 12 : 6,
    paddingBottom: 14,
    gap: 12,
  },
  side: { flex: 1, alignItems: 'flex-start' },
  rightSide: { alignItems: 'flex-end' },
  action: { minHeight: 32, justifyContent: 'center' },
  title: { flexShrink: 1, alignItems: 'center' },
  left: { fontFamily: fonts.regular, fontSize: 16 },
  right: { fontFamily: fonts.semibold, fontSize: 16 },
});

export { SheetHeader };
