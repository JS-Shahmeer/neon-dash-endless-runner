import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { GlassCard } from '../src/components/GlassCard';
import { PriceButton } from '../src/components/PriceButton';
import { ScreenBackground } from '../src/components/ScreenBackground';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { SpinningCoin } from '../src/components/CoinCounter';
import { describeMission, isComplete, msUntilReset, type Mission } from '../src/game/missions';
import { useProgressStore } from '../src/store/progressStore';
import { colors, fonts, spacing } from '../src/theme';

function ProgressBar({ value, color }: { value: number; color: string }) {
  const style = useAnimatedStyle(() => ({ width: withTiming(`${Math.round(value * 100)}%`, { duration: 600 }) }));
  return (
    <View style={styles.barTrack}>
      <Animated.View style={[styles.barFill, { backgroundColor: color, shadowColor: color }, style]} />
    </View>
  );
}

function MissionCard({ m, index }: { m: Mission; index: number }) {
  const claim = useProgressStore((s) => s.claimMission);
  const done = isComplete(m);
  const color = m.claimed ? colors.textSecondary : done ? colors.green : colors.cyan;
  return (
    <Animated.View entering={FadeInDown.delay(100 * index).duration(400)}>
      <GlassCard style={[styles.card, done && !m.claimed && { borderColor: colors.green }]}>
        <View style={styles.cardTop}>
          <Text style={[styles.title, m.claimed && styles.claimed]}>{describeMission(m)}</Text>
          <View style={styles.reward}>
            <SpinningCoin size={14} />
            <Text style={styles.rewardText}>{m.reward}</Text>
          </View>
        </View>
        <ProgressBar value={m.progress / m.target} color={color} />
        <View style={styles.cardBottom}>
          <Text style={styles.count}>
            {m.progress.toLocaleString()} / {m.target.toLocaleString()}
          </Text>
          {done && !m.claimed && (
            <PriceButton price={null} label="CLAIM" affordable onBuy={() => claim(m.id) > 0} />
          )}
          {m.claimed && <Text style={styles.doneText}>CLAIMED ✓</Text>}
        </View>
      </GlassCard>
    </Animated.View>
  );
}

function useResetCountdown() {
  const [ms, setMs] = useState(() => msUntilReset(new Date()));
  useEffect(() => {
    const t = setInterval(() => setMs(msUntilReset(new Date())), 30_000);
    return () => clearInterval(t);
  }, []);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

export default function Missions() {
  const { missions, refreshMissions } = useProgressStore();
  const resetIn = useResetCountdown();
  useEffect(() => {
    refreshMissions();
  }, [refreshMissions]);

  return (
    <ScreenBackground>
      <ScreenHeader title="MISSIONS" />
      <ScrollView contentContainerStyle={styles.list}>
        <Text style={styles.sub}>DAILY GOALS · NEW ONES IN {resetIn.toUpperCase()}</Text>
        {missions?.missions.map((m, i) => <MissionCard key={m.id} m={m} index={i} />)}
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, gap: spacing.md },
  sub: { color: colors.textSecondary, fontFamily: fonts.headingMedium, fontSize: 11, letterSpacing: 2, marginBottom: 4 },
  card: { gap: spacing.sm, padding: spacing.md },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { color: colors.textPrimary, fontFamily: fonts.bodyBold, fontSize: 16, flex: 1 },
  claimed: { color: colors.textSecondary, textDecorationLine: 'line-through' },
  reward: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rewardText: { color: colors.gold, fontFamily: fonts.headingBold, fontSize: 15 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(165, 165, 200, 0.18)', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  cardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
  count: { color: colors.textSecondary, fontFamily: fonts.headingMedium, fontSize: 12 },
  doneText: { color: colors.green, fontFamily: fonts.headingBold, fontSize: 12, letterSpacing: 1 },
});
