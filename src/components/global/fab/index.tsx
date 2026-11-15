import { IconProps } from 'phosphor-react-native';
import { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { LinearFill } from '@/components/global/gradient';
import { useTabBarSpace } from '@/components/global/tab-bar';
import { Touchable } from '@/components/global/touchable';
import { shadow } from '@/theme';

// Gold floating action button above the pill tab bar. Springs in on mount.
function Fab({ icon: Icon, onPress, label }: { icon: ComponentType<IconProps>; onPress: () => void; label: string }) {
  const { fabBottom } = useTabBarSpace();
  return (
    <Animated.View entering={ZoomIn.springify().damping(14)} style={[styles.wrap, { bottom: fabBottom }]}>
      <Touchable onPress={onPress} accessibilityLabel={label} rippleColor="rgba(255,255,255,0.25)" style={styles.fab}>
        <LinearFill />
        <View style={styles.icon}>
          <Icon size={25} color="#FFFFFF" weight="bold" />
        </View>
      </Touchable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', right: 22, borderRadius: 28, boxShadow: shadow.fab },
  fab: { width: 56, height: 56, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  icon: { alignItems: 'center', justifyContent: 'center' },
});

export { Fab };
