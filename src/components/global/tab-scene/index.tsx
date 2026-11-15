import { useFocusEffect } from 'expo-router';
import { ReactNode, useCallback } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

// Design motion: tab switch = fade + 10px rise over 0.35s.
const DURATION = 350;
const RISE = 10;

// Wraps each tab screen (Tabs `screenLayout`) and plays the tab transition whenever the tab gains focus.
// Done with Reanimated instead of the navigator's own `fade`: that one runs on RN's native driver,
// and a tab mounting for the first time can miss the animation and stay invisible.
function TabScene({ children }: { children: ReactNode }) {
  const progress = useSharedValue(0);

  useFocusEffect(
    useCallback(() => {
      progress.set(0);
      progress.set(withTiming(1, { duration: DURATION, easing: Easing.out(Easing.cubic) }));
    }, [progress]),
  );

  const style = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * RISE }],
  }));

  return <Animated.View style={[styles.scene, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ scene: { flex: 1 } });

export { TabScene };
