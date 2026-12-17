import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { GlassCard } from '../src/components/GlassCard';
import { NeonButton } from '../src/components/NeonButton';
import { NeonSwitch } from '../src/components/NeonSwitch';
import { PriceButton } from '../src/components/PriceButton';
import { ScreenBackground } from '../src/components/ScreenBackground';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { useProgressStore } from '../src/store/progressStore';
import { useSettingsStore } from '../src/store/settingsStore';
import { colors, fonts, spacing } from '../src/theme';

function Record({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.record}>
      <Text style={styles.recordValue}>{value.toLocaleString()}</Text>
      <Text style={styles.recordLabel}>{label}</Text>
    </View>
  );
}

const ROWS = [
  { key: 'music', label: 'Music', hint: 'Looping synthwave track' },
  { key: 'sfx', label: 'Sound effects', hint: 'Coins, jumps, crashes' },
  { key: 'haptics', label: 'Haptics', hint: 'Vibration feedback' },
] as const;

export default function Settings() {
  const settings = useSettingsStore();
  const { reset, bestScore, totalRuns, stats, tutorialDone, setTutorialDone } = useProgressStore();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <ScreenBackground>
      <ScreenHeader title="SETTINGS" />
      <ScrollView contentContainerStyle={styles.list}>
        <Animated.View entering={FadeInDown.duration(350)}>
          <GlassCard style={styles.card}>
            {ROWS.map((r, i) => (
              <View key={r.key} style={[styles.row, i > 0 && styles.divider]}>
                <View style={styles.rowText}>
                  <Text style={styles.label}>{r.label}</Text>
                  <Text style={styles.hint}>{r.hint}</Text>
                </View>
                <NeonSwitch value={settings[r.key]} onChange={() => settings.toggle(r.key)} />
              </View>
            ))}
          </GlassCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(60).duration(350)}>
          <GlassCard style={styles.card}>
            <Text style={styles.label}>Records</Text>
            <View style={styles.records}>
              <Record label="BEST SCORE" value={bestScore} />
              <Record label="RUNS" value={totalRuns} />
              <Record label="METRES RUN" value={stats.distance} />
              <Record label="COINS EARNED" value={stats.coins} />
              <Record label="BOSSES BEATEN" value={stats.bosses ?? 0} />
              <Record label="TUNNELS" value={stats.tunnels ?? 0} />
            </View>
          </GlassCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(90).duration(350)}>
          <GlassCard style={styles.card}>
            <View style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.label}>Tutorial</Text>
                <Text style={styles.hint}>
                  {tutorialDone ? 'Show the swipe lesson again next run' : 'Plays at the start of your next run'}
                </Text>
              </View>
              <PriceButton
                price={null}
                label={tutorialDone ? 'REPLAY' : 'QUEUED'}
                affordable
                onBuy={() => {
                  setTutorialDone(false);
                  return true;
                }}
              />
            </View>
          </GlassCard>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).duration(350)}>
          <GlassCard style={styles.card}>
            <Text style={styles.label}>Progress</Text>
            <Text style={styles.hint}>
              Best {bestScore.toLocaleString()} · {totalRuns.toLocaleString()} {totalRuns === 1 ? 'run' : 'runs'}. Everything is saved only on this phone.
            </Text>
            <View style={styles.resetRow}>
              {done ? (
                <Text style={styles.doneText}>Progress reset.</Text>
              ) : (
                <NeonButton
                  label={confirming ? 'TAP AGAIN TO ERASE' : 'RESET PROGRESS'}
                  variant={confirming ? 'primary' : 'ghost'}
                  onPress={() => {
                    if (!confirming) {
                      setConfirming(true);
                      setTimeout(() => setConfirming(false), 4000);
                      return;
                    }
                    reset();
                    setConfirming(false);
                    setDone(true);
                  }}
                />
              )}
            </View>
          </GlassCard>
        </Animated.View>

        <Text style={styles.footer}>NEON DASH v0.1 · made with Expo + Skia</Text>
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  records: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm, rowGap: spacing.md },
  record: { width: '50%' },
  recordValue: { color: colors.cyan, fontFamily: fonts.headingBold, fontSize: 18 },
  recordLabel: { color: colors.textSecondary, fontFamily: fonts.headingMedium, fontSize: 9, letterSpacing: 1.5, marginTop: 2 },
  list: { padding: spacing.md, gap: spacing.md },
  card: { padding: spacing.md, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: 'rgba(0, 240, 255, 0.12)' },
  rowText: { gap: 2, flex: 1, paddingRight: 10 },
  label: { color: colors.textPrimary, fontFamily: fonts.bodyBold, fontSize: 16 },
  hint: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 12 },
  resetRow: { alignItems: 'center', marginTop: spacing.md },
  doneText: { color: colors.green, fontFamily: fonts.bodyBold, fontSize: 14 },
  footer: { textAlign: 'center', color: colors.textSecondary, fontFamily: fonts.body, fontSize: 11, marginTop: spacing.lg },
});
