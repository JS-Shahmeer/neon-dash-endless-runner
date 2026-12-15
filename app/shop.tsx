import { Canvas, Picture } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { GlassCard } from '../src/components/GlassCard';
import { PriceButton } from '../src/components/PriceButton';
import { ScreenBackground } from '../src/components/ScreenBackground';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { HOVERBOARD_PRICE, UPGRADES, upgradeCost } from '../src/game/catalog';
import { MAX_UPGRADE_LEVEL } from '../src/game/constants';
import { powerUpDuration } from '../src/game/engine';
import type { PowerUpKind } from '../src/game/entities/PowerUp';
import { makeIconPicture } from '../src/game/render/icons';
import { useProgressStore } from '../src/store/progressStore';
import { colors, fonts, powerUpColors, spacing } from '../src/theme';

function Icon({ kind }: { kind: PowerUpKind }) {
  const pic = useMemo(() => makeIconPicture(kind, 52), [kind]);
  return (
    <View style={[styles.iconWrap, { borderColor: powerUpColors[kind] }]}>
      <Canvas style={{ width: 52, height: 52 }}>
        <Picture picture={pic} />
      </Canvas>
    </View>
  );
}

export default function Shop() {
  const { coins, upgrades, hoverboards, buyUpgrade, buyHoverboard } = useProgressStore();

  return (
    <ScreenBackground>
      <ScreenHeader title="SHOP" />
      <ScrollView contentContainerStyle={styles.list}>
        <Text style={styles.section}>POWER-UP UPGRADES</Text>
        {UPGRADES.map((u, i) => {
          const level = upgrades[u.kind];
          const cost = upgradeCost(level);
          const now = powerUpDuration(u.kind, level);
          const next = powerUpDuration(u.kind, Math.min(MAX_UPGRADE_LEVEL, level + 1));
          return (
            <Animated.View key={u.kind} entering={FadeInDown.delay(80 * i).duration(350)}>
              <GlassCard style={styles.card}>
                <Icon kind={u.kind} />
                <View style={styles.info}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.name, { color: powerUpColors[u.kind] }]}>
                    {u.name}
                  </Text>
                  <Text style={styles.blurb}>{u.blurb}</Text>
                  <Text style={styles.duration}>
                    {now.toFixed(1)}s{cost !== null ? `  →  ${next.toFixed(1)}s` : ''}
                  </Text>
                  <View style={styles.pips}>
                    {Array.from({ length: MAX_UPGRADE_LEVEL }, (_, n) => (
                      <View
                        key={n}
                        style={[
                          styles.pip,
                          n < level && { backgroundColor: powerUpColors[u.kind], shadowColor: powerUpColors[u.kind] },
                        ]}
                      />
                    ))}
                  </View>
                </View>
                <PriceButton
                  price={cost}
                  label={cost === null ? 'MAXED' : undefined}
                  affordable={cost !== null && coins >= cost}
                  onBuy={() => (cost === null ? true : buyUpgrade(u.kind))}
                />
              </GlassCard>
            </Animated.View>
          );
        })}

        <Text style={styles.section}>CONSUMABLES</Text>
        <Animated.View entering={FadeInDown.delay(300).duration(350)}>
          <GlassCard style={styles.card}>
            <Icon kind="hoverboard" />
            <View style={styles.info}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.name, { color: powerUpColors.hoverboard }]}>
                HOVERBOARD
              </Text>
              <Text style={styles.blurb}>Double-tap in a run. Survives one crash.</Text>
              <Text style={styles.duration}>Owned: {hoverboards}</Text>
            </View>
            <PriceButton price={HOVERBOARD_PRICE} affordable={coins >= HOVERBOARD_PRICE} onBuy={buyHoverboard} />
          </GlassCard>
        </Animated.View>
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  section: {
    color: colors.textSecondary,
    fontFamily: fonts.headingMedium,
    fontSize: 12,
    letterSpacing: 3,
    marginTop: spacing.sm,
  },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11, 11, 31, 0.6)',
  },
  info: { flex: 1, gap: 3 },
  name: { fontFamily: fonts.headingBold, fontSize: 14, letterSpacing: 1 },
  blurb: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 12 },
  duration: { color: colors.textPrimary, fontFamily: fonts.bodyBold, fontSize: 12, marginTop: 2 },
  pips: { flexDirection: 'row', gap: 5, marginTop: 4 },
  pip: {
    width: 18,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(165, 165, 200, 0.25)',
    shadowOpacity: 0.9,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
});
