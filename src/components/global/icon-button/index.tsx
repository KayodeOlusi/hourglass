import { IconProps } from 'phosphor-react-native';
import { ComponentType } from 'react';
import { StyleSheet } from 'react-native';

import { Touchable } from '@/components/global/touchable';
import { useTheme } from '@/theme';

type IconButtonProps = {
  icon: ComponentType<IconProps>;
  onPress: () => void;
  label: string; // accessibility label
  size?: number; // circle diameter
  iconSize?: number;
  variant?: 'glass' | 'outline'; // glass: white tint over the navy header; outline: hairline circle
  weight?: IconProps['weight'];
};

// Round icon button: the event header's glass buttons and the create sheet's outlined ones.
function IconButton({ icon: Icon, onPress, label, size = 38, iconSize = 18, variant = 'glass', weight }: IconButtonProps) {
  const { colors } = useTheme();
  const glass = variant === 'glass';
  return (
    <Touchable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={6}
      rippleColor={glass ? 'rgba(255,255,255,0.25)' : undefined}
      style={[
        styles.button,
        { width: size, height: size, borderRadius: size / 2 },
        glass ? styles.glass : { borderWidth: 1, borderColor: colors.border },
      ]}>
      <Icon size={iconSize} color={glass ? '#FFFFFF' : colors.text} weight={weight} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glass: { backgroundColor: 'rgba(255, 255, 255, 0.18)' },
});

export { IconButton };
