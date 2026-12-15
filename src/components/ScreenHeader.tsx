import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tapFeedback } from '../game/feedback';
import { useProgressStore } from '../store/progressStore';
import { colors, fonts, spacing } from '../theme';
import { CoinBalance } from './CoinCounter';
import { MenuIcon } from './MenuIcon';

/** Back button, glowing title and the coin balance, shared by the menu screens. */
export function ScreenHeader({ title }: { title: string }) {
  const coins = useProgressStore((s) => s.coins);
  return (
    <View style={styles.row}>
      <Pressable
        hitSlop={12}
        style={styles.back}
        onPress={() => {
          tapFeedback();
          router.back();
        }}
      >
        <MenuIcon name="back" size={26} color={colors.cyan} />
      </Pressable>
      <Text style={styles.title}>{title}</Text>
      <CoinBalance value={coins} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.textPrimary,
    fontFamily: fonts.heading,
    fontSize: 22,
    letterSpacing: 3,
    textShadowColor: colors.cyan,
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
});
