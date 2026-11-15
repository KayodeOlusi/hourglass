import { Check } from 'phosphor-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/global/bottom-sheet';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { fonts, spacing, useTheme } from '@/theme';

type Option<T> = { label: string; value: T };

type OptionSheetProps<T> = {
  visible: boolean;
  title: string;
  options: Option<T>[];
  selected: T;
  onSelect: (value: T) => void;
  onClose: () => void;
};

// A list of choices in a bottom sheet (reminder time, duration, repeat). Used on both platforms, since
// Android alerts can't hold more than three options.
function OptionSheet<T>({ visible, title, options, selected, onSelect, onClose }: OptionSheetProps<T>) {
  const { colors } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeight={0.7}>
      {(close) => (
        <>
          <Text variant="cardTitle" style={styles.title}>
            {title}
          </Text>
          <ScrollView bounces={false} contentContainerStyle={styles.list}>
            {options.map((option, index) => {
              const active = option.value === selected;
              return (
                <Touchable
                  key={option.label}
                  onPress={() => close(() => onSelect(option.value))}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.row,
                    index < options.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.border },
                  ]}>
                  <Text variant="rowLabel" color={active ? 'navy' : 'text'} style={active && styles.activeLabel}>
                    {option.label}
                  </Text>
                  {active && (
                    <View style={[styles.check, { backgroundColor: colors.gold }]}>
                      <Check size={13} color="#FFFFFF" weight="bold" />
                    </View>
                  )}
                </Touchable>
              );
            })}
          </ScrollView>
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: spacing.screenX, paddingTop: 14, paddingBottom: 6 },
  list: { paddingHorizontal: spacing.screenX, paddingBottom: 4 },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  activeLabel: { fontFamily: fonts.semibold },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});

export { OptionSheet };
export type { Option };
