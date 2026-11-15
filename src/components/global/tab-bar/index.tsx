import { Tabs } from 'expo-router';
import { Bell, CalendarDots, IconProps, NotePencil, UserCircle } from 'phosphor-react-native';
import { ComponentProps, ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { fonts, shadow, useTheme } from '@/theme';

const ICONS: Record<string, ComponentType<IconProps>> = {
  events: CalendarDots,
  notes: NotePencil,
  activity: Bell,
  profile: UserCircle,
};

// expo-router doesn't re-export the tab bar's props type, so take it from Tabs' `tabBar` option.
type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const PILL_HEIGHT = 66;

// Where the floating pill sits, so screens can pad their content and place the FAB above it.
function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  const pillBottom = Math.max(insets.bottom - 12, 16);
  const fabBottom = pillBottom + PILL_HEIGHT + 10;
  return { pillBottom, fabBottom, contentBottom: fabBottom + 56 + 16 };
}

// Floating pill tab bar (Figma 413:851): inset 16 at the sides, line icons, filled + navy when active.
function TabBar({ state, descriptors, navigation }: TabBarProps) {
  const { colors } = useTheme();
  const { pillBottom } = useTabBarSpace();

  return (
    <View
      style={[styles.pill, { bottom: pillBottom, backgroundColor: colors.surface, borderColor: colors.border }]}
      accessibilityRole="tablist">
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const Icon = ICONS[route.name] ?? CalendarDots;
        const label = descriptors[route.key].options.title ?? route.name;
        const color = focused ? colors.navy : colors.dim;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };

        return (
          <Touchable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            borderless
            style={styles.tab}>
            <Icon size={23} color={color} weight={focused ? 'fill' : 'regular'} />
            <Text style={[styles.label, { color, fontFamily: focused ? fonts.semibold : fonts.medium }]}>{label}</Text>
          </Touchable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: PILL_HEIGHT,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    boxShadow: shadow.pill,
  },
  tab: { width: 62, alignItems: 'center', gap: 4, paddingVertical: 4 },
  label: { fontSize: 10.5 },
});

export { TabBar, useTabBarSpace };
