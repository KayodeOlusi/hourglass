import { StyleProp, StyleSheet, View, ViewProps, ViewStyle } from 'react-native';

import { radius, useTheme } from '@/theme';

type CardProps = ViewProps & { style?: StyleProp<ViewStyle>; tone?: 'surface' | 'soft' };

// Rounded card with a hairline border and no shadow (design rule). `soft` is the navy-tinted variant.
function Card({ style, tone = 'surface', ...props }: CardProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: tone === 'soft' ? colors.navySoft : colors.surface, borderColor: colors.border },
        style,
      ]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.card, overflow: 'hidden' },
});

export { Card };
