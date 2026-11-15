import { router } from 'expo-router';
import { ArrowLeft, CaretLeft } from 'phosphor-react-native';
import { Platform, StyleSheet, View } from 'react-native';

import { Text } from '@/components/global/text';
import { Touchable } from '@/components/global/touchable';
import { spacing, useTheme } from '@/theme';

// Pushed-screen header with the platform's back icon: caret + centered title on iOS, arrow +
// left-aligned title on Android.
function ScreenHeader({ title }: { title: string }) {
  const { colors } = useTheme();
  const ios = Platform.OS === 'ios';
  const Back = ios ? CaretLeft : ArrowLeft;
  return (
    <View style={styles.header}>
      <Touchable onPress={() => router.back()} accessibilityLabel="Back" hitSlop={10} borderless style={styles.back}>
        <Back size={22} color={colors.text} weight={ios ? 'bold' : 'regular'} />
      </Touchable>
      <Text variant="cardTitle" style={[styles.title, ios ? styles.centered : styles.leading]} numberOfLines={1}>
        {title}
      </Text>
      {ios && <View style={styles.back} />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.screenX - 6, paddingVertical: 8, gap: 8 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
  centered: { textAlign: 'center' },
  leading: { textAlign: 'left' },
});

export { ScreenHeader };
