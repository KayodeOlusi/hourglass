import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { RecordingBar } from '@/components/ai/recording-bar';
import { TabBar, useTabBarSpace } from '@/components/global/tab-bar';
import { TabScene } from '@/components/global/tab-scene';
import { useNotificationResponses } from '@/reminders/responses';

const FAB_SPACE = 22 + 56 + 12; // the FAB's right inset + its size + a gap

// Events / Notes / Activity / Profile with the floating pill bar. The tab transition (fade + 10px
// rise) comes from TabScene; the navigator's own animation stays off (see TabScene for why). While
// AI notes are recording, a pill above the tab bar shows it on every tab.
export default function TabsLayout() {
  const { fabBottom } = useTabBarSpace();
  useNotificationResponses();

  return (
    <View style={styles.screen}>
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        screenLayout={({ children }) => <TabScene>{children}</TabScene>}
        screenOptions={{ headerShown: false, animation: 'none' }}>
        <Tabs.Screen name="events" options={{ title: 'Events' }} />
        <Tabs.Screen name="notes" options={{ title: 'Notes' }} />
        <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>
      <View pointerEvents="box-none" style={[styles.recording, { bottom: fabBottom + 4 }]}>
        <RecordingBar floating />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  recording: { position: 'absolute', left: 16, right: FAB_SPACE },
});
