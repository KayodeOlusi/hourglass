import { router } from 'expo-router';
import { CheckCircle, Sparkle } from 'phosphor-react-native';
import { StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/global/bottom-sheet';
import { LinearFill } from '@/components/global/gradient';
import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { useAiWaitlist } from '@/hooks/api/user';
import { fonts, radius, useTheme } from '@/theme';

const POINTS = ['Automatic, on-device transcription', 'Summaries saved straight to your notes', 'Action items & follow-ups extracted'];

// AI Event Summaries sheet (Figma 413:1809). The route is a transparent modal; the sheet draws itself
// pinned to the bottom and pops the route once it has animated away.
export default function AiSheet() {
  const { colors } = useTheme();
  const { joined, join } = useAiWaitlist();

  return (
    <BottomSheet visible modal={false} onClose={() => router.back()}>
      {(close) => (
        <View style={styles.content}>
          <View style={styles.tile}>
            <LinearFill />
            <Sparkle size={32} color="#FFFFFF" weight="fill" />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>AI Event Summaries</Text>
          <Text variant="paragraph" color="dim" style={styles.text}>
            Soon, Hourglass will quietly listen during your events and turn the audio into clean, structured notes — so you can stay
            present.
          </Text>
          <View style={styles.points}>
            {POINTS.map((point) => (
              <View key={point} style={styles.point}>
                <CheckCircle size={20} color={colors.gold} weight="fill" />
                <Text variant="small" style={styles.pointText}>
                  {point}
                </Text>
              </View>
            ))}
          </View>
          <Touchable
            onPress={joined ? () => close() : join}
            rippleColor="rgba(255,255,255,0.2)"
            style={[styles.primary, { backgroundColor: colors.navy }]}>
            <Text style={[styles.primaryText, { color: colors.onNavy }]}>
              {joined ? "You're on the list — we'll let you know" : 'Join the waitlist'}
            </Text>
          </Touchable>
          <Touchable onPress={() => close()} style={styles.later}>
            <Text style={[styles.laterText, { color: colors.dim }]}>{joined ? 'Close' : 'Maybe later'}</Text>
          </Touchable>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', paddingTop: 16, paddingHorizontal: 26, paddingBottom: 8, gap: 9 },
  tile: { width: 66, height: 66, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 23, letterSpacing: -0.46, paddingTop: 7 },
  text: { textAlign: 'center', lineHeight: 23.2 },
  points: { alignSelf: 'stretch', gap: 9, paddingTop: 11, paddingBottom: 13 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  pointText: { fontFamily: fonts.medium },
  primary: { alignSelf: 'stretch', alignItems: 'center', padding: 16, borderRadius: radius.button, overflow: 'hidden' },
  primaryText: { fontFamily: fonts.semibold, fontSize: 16 },
  later: { paddingTop: 8, paddingBottom: 6, paddingHorizontal: 6 },
  laterText: { fontFamily: fonts.medium, fontSize: 15 },
});
