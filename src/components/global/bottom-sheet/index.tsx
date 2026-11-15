import { ReactNode, useCallback, useEffect } from 'react';
import { BackHandler, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, shadow, useTheme } from '@/theme';

// Design motion: sheets move on translateY with cubic-bezier(.32,.72,0,1).
const SHEET_EASING = Easing.bezier(0.32, 0.72, 0, 1);
const DISMISS_DISTANCE = 90;
const DISMISS_VELOCITY = 900;

type Close = (then?: () => void) => void;

type BottomSheetProps = {
  visible: boolean;
  // Called once the sheet has animated away; the parent hides it (or pops the route).
  onClose: () => void;
  // Content, or a function given `close` so buttons inside can animate the sheet out first.
  children: ReactNode | ((close: Close) => ReactNode);
  // true: renders in its own Modal (sheets opened from a screen). false: renders in place, for a
  // route presented as a transparent modal (e.g. /ai).
  modal?: boolean;
  maxHeight?: number; // fraction of the screen, default 0.85
};

// The app's bottom sheet (Figma 413:1817): pinned to the bottom edge, full width, 30pt top corners,
// grabber, sheet shadow, safe-area padding. The backdrop fades while the sheet slides up; drag down,
// tap outside or press back to dismiss. The same on iOS and Android.
function BottomSheet({ visible, onClose, children, modal = true, maxHeight = 0.85 }: BottomSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0); // 0 hidden, 1 shown
  const drag = useSharedValue(0); // finger offset while dragging down

  useEffect(() => {
    if (!visible) return;
    drag.set(0);
    progress.set(withTiming(1, { duration: 380, easing: SHEET_EASING }));
  }, [visible, progress, drag]);

  const finish = useCallback(
    (then?: () => void) => {
      onClose();
      then?.();
    },
    [onClose],
  );

  const close = useCallback<Close>(
    (then) => {
      progress.set(
        withTiming(0, { duration: 260, easing: SHEET_EASING }, (finished) => {
          if (finished) runOnJS(finish)(then);
        }),
      );
    },
    [progress, finish],
  );

  // Android back animates the sheet out (the Modal handles this itself via onRequestClose).
  useEffect(() => {
    if (modal || !visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [modal, visible, close]);

  const pan = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate((e) => {
      drag.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) {
        runOnJS(close)(undefined);
      } else {
        drag.set(withSpring(0, { damping: 18, stiffness: 220 }));
      }
    });

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * height * maxHeight + drag.get() }],
  }));

  const sheet = (
    <GestureHandlerRootView style={styles.root}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Close" />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, 16), maxHeight: height * maxHeight },
            sheetStyle,
          ]}>
          <View style={styles.grabberArea}>
            <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          </View>
          {typeof children === 'function' ? children(close) : children}
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );

  if (!modal) return visible ? sheet : null;
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close()}>
      {sheet}
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    boxShadow: shadow.sheet,
  },
  grabberArea: { alignItems: 'center', paddingTop: 11, paddingBottom: 4 },
  grabber: { width: 38, height: 5, borderRadius: 999 },
});

export { BottomSheet };
export type { Close as CloseSheet };
