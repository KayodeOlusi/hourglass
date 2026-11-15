import { ReactNode } from 'react';
import { Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';

type TouchableProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  rippleColor?: string;
  borderless?: boolean;
};

// Press feedback that follows the platform: ripple on Android, dimming on iOS.
function Touchable({ style, children, rippleColor = 'rgba(30, 48, 97, 0.1)', borderless, ...props }: TouchableProps) {
  return (
    <Pressable
      accessibilityRole="button"
      android_ripple={{ color: rippleColor, borderless, foreground: true }}
      style={({ pressed }) => [style, Platform.OS === 'ios' && pressed && { opacity: 0.6 }]}
      {...props}>
      {children}
    </Pressable>
  );
}

export { Touchable };
export type { TouchableProps };
