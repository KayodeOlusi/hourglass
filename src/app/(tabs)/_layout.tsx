import { Tabs } from 'expo-router';

import { TabBar } from '@/components/global/tab-bar';
import { TabScene } from '@/components/global/tab-scene';

// Events / Notes / Activity / Profile with the floating pill bar. The tab transition (fade + 10px
// rise) comes from TabScene; the navigator's own animation stays off (see TabScene for why).
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenLayout={({ children }) => <TabScene>{children}</TabScene>}
      screenOptions={{ headerShown: false, animation: 'none' }}>
      <Tabs.Screen name="events" options={{ title: 'Events' }} />
      <Tabs.Screen name="notes" options={{ title: 'Notes' }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
