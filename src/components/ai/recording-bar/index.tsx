import { router } from 'expo-router';
import { Stop } from 'phosphor-react-native';
import { useEffect } from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { useElapsed, useRecording } from '@/hooks/api/summaries';
import { fonts, shadow, useTheme } from '@/theme';

const pad = (value: number) => String(value).padStart(2, '0');

function formatElapsed(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

type RecordingBarProps = {
  // floating: the pill over the tabs (opens the event); inline: inside the event's own screens.
  floating?: boolean;
  style?: StyleProp<ViewStyle>;
};

// Shown while AI notes are recording: a pulsing dot, elapsed time, words heard, and Stop. While
// paused (another app took the mic), the dot is still and tapping the bar tries again.
function RecordingBar({ floating, style }: RecordingBarProps) {
  const { colors } = useTheme();
  const recording = useRecording();
  const elapsed = useElapsed(recording.startedAt);
  const stopping = recording.status === 'stopping';
  const paused = recording.status === 'paused';

  if (!recording.active) return null;

  const open = () => {
    if (recording.eventId && recording.occurrenceDate) {
      router.push({ pathname: '/event/[id]', params: { id: recording.eventId, date: recording.occurrenceDate } });
    }
  };

  const words = recording.words === 1 ? '1 word' : `${recording.words} words`;
  const status = paused
    ? 'Mic in use by another app · Tap to resume'
    : recording.status === 'starting'
      ? 'Starting…'
      : stopping
        ? 'Saving…'
        : `${formatElapsed(elapsed)} · ${words}`;

  return (
    <Touchable
      onPress={paused ? recording.resume : floating ? open : undefined}
      disabled={!paused && !floating}
      accessibilityLabel={paused ? 'AI notes paused. Resume recording' : `Recording AI notes for ${recording.eventTitle}`}
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderColor: colors.border },
        floating && styles.floating,
        style,
      ]}>
      {paused ? <View style={[styles.dot, { backgroundColor: colors.dim }]} /> : <PulsingDot color={colors.danger} />}
      <View style={styles.text}>
        <Text variant="label" numberOfLines={1}>
          {paused ? 'AI notes paused' : floating ? recording.eventTitle : 'Recording AI notes'}
        </Text>
        <Text variant="caption" color="dim" numberOfLines={1}>
          {status}
        </Text>
      </View>
      <Touchable
        onPress={recording.stop}
        disabled={stopping}
        accessibilityLabel="Stop recording"
        rippleColor="rgba(255,255,255,0.25)"
        style={[styles.stop, { backgroundColor: colors.danger }]}>
        {stopping ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Stop size={13} color="#FFFFFF" weight="fill" />}
        <Text style={styles.stopText}>Stop</Text>
      </Touchable>
    </Touchable>
  );
}

function PulsingDot({ color }: { color: string }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.set(withRepeat(withTiming(0.25, { duration: 800, easing: Easing.inOut(Easing.ease) }), -1, true));
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingLeft: 15,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
  floating: { boxShadow: shadow.pill },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  text: { flex: 1, gap: 1 },
  stop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  stopText: { fontFamily: fonts.semibold, fontSize: 13, color: '#FFFFFF' },
});

export { RecordingBar };
