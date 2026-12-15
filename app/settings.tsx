import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { GlassCard } from '../src/components/GlassCard';
import { NeonButton } from '../src/components/NeonButton';
import { NeonSwitch } from '../src/components/NeonSwitch';
import { ScreenBackground } from '../src/components/ScreenBackground';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { useProgressStore } from '../src/store/progressStore';
import { useSettingsStore } from '../src/store/settingsStore';
import { colors, fonts, spacing } from '../src/theme';

const ROWS = [
  { key: 'music', label: 'Music', hint: 'Looping synthwave track' },
  { key: 'sfx', label: 'Sound effects', hint: 'Coins, jumps, crashes' },
  { key: 'haptics', label: 'Haptics', hint: 'Vibration feedback' },
] as const;

export default function Settings() {
  const settings = useSettingsStore();
  const { reset, bestScore, totalRuns } = useProgressStore();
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

        <Animated.View entering={FadeInDown.delay(120).duration(350)}>
          <GlassCard style={styles.card}>
            <Text style={styles.label}>Progress</Text>
            <Text style={styles.hint}>
              Best {bestScore.toLocaleString()} · {totalRuns.toLocaleString()} runs. Everything is saved only on this phone.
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
  list: { padding: spacing.md, gap: spacing.md },
  card: { padding: spacing.md, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: 'rgba(0, 240, 255, 0.12)' },
  rowText: { gap: 2 },
  label: { color: colors.textPrimary, fontFamily: fonts.bodyBold, fontSize: 16 },
  hint: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 12 },
  resetRow: { alignItems: 'center', marginTop: spacing.md },
  doneText: { color: colors.green, fontFamily: fonts.bodyBold, fontSize: 14 },
  footer: { textAlign: 'center', color: colors.textSecondary, fontFamily: fonts.body, fontSize: 11, marginTop: spacing.lg },
});
