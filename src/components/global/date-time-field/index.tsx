import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { IconProps } from 'phosphor-react-native';
import { ComponentType, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { formatDate, formatTime } from '@/lib/format';
import { useTheme } from '@/theme';

type DateTimeFieldProps = {
  icon: ComponentType<IconProps>;
  label: string;
  mode: 'date' | 'time';
  value: Date;
  onChange: (value: Date) => void;
  bordered?: boolean;
};

// A form row that picks a date or time natively: Android opens the system dialog, iOS expands an
// inline picker under the row.
function DateTimeField({ icon: Icon, label, mode, value, onChange, bordered }: DateTimeFieldProps) {
  const { colors, scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const text = mode === 'date' ? formatDate(value) : formatTime(value);

  const onPress = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value, mode, onValueChange: (_, date) => onChange(date) });
    } else {
      setOpen((current) => !current);
    }
  };

  return (
    <View style={bordered && { borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Touchable onPress={onPress} style={styles.row} accessibilityLabel={`${label}, ${text}`}>
        <Icon size={19} color={colors.gold} />
        <Text variant="rowLabel" style={styles.label}>
          {label}
        </Text>
        <Text variant="rowLabel" color={open ? 'navy' : 'dim'}>
          {text}
        </Text>
      </Touchable>
      {open && Platform.OS === 'ios' && (
        <DateTimePicker
          value={value}
          mode={mode}
          display={mode === 'date' ? 'inline' : 'spinner'}
          minuteInterval={5}
          accentColor={colors.navy}
          themeVariant={scheme}
          onValueChange={(_, date) => onChange(date)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 15, paddingBottom: 16 },
  label: { flex: 1 },
});

export { DateTimeField };
