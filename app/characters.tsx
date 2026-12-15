import { Canvas, Picture, type SkPicture } from '@shopify/react-native-skia';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { PriceButton } from '../src/components/PriceButton';
import { ScreenBackground } from '../src/components/ScreenBackground';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { CHARACTERS, type Character } from '../src/game/catalog';
import { createGame, step } from '../src/game/engine';
import { GameRenderer } from '../src/game/render/GameRenderer';
import { useProgressStore } from '../src/store/progressStore';
import { colors, fonts, radii, spacing } from '../src/theme';

const GAP = 18;

/** Renders a still of the runner on the track in this character's colours. */
function makePreview(c: Character, w: number, h: number): SkPicture {
  const r = new GameRenderer(w, h, c);
  const g = createGame(1, { demo: true });
  let pic: SkPicture | null = null;
  for (let i = 0; i < 24; i++) {
    step(g, 1 / 60);
    pic = r.draw(g, i / 60);
  }
  return pic!;
}

function Card({
  c,
  index,
  width,
  height,
  scrollX,
}: {
  c: Character;
  index: number;
  width: number;
  height: number;
  scrollX: SharedValue<number>;
}) {
  const { coins, ownedCharacters, selectedCharacter, buyCharacter, selectCharacter } = useProgressStore();
  const owned = ownedCharacters.includes(c.id);
  const selected = selectedCharacter === c.id;
  const previewH = height * 0.68;
  const preview = useMemo(() => makePreview(c, width, previewH), [c, width, previewH]);
  const stepW = width + GAP;

  const tilt = useAnimatedStyle(() => {
    const input = [(index - 1) * stepW, index * stepW, (index + 1) * stepW];
    return {
      transform: [
        { perspective: 900 },
        { rotateY: `${interpolate(scrollX.value, input, [38, 0, -38], Extrapolation.CLAMP)}deg` },
        { scale: interpolate(scrollX.value, input, [0.84, 1, 0.84], Extrapolation.CLAMP) },
      ],
      opacity: interpolate(scrollX.value, input, [0.55, 1, 0.55], Extrapolation.CLAMP),
    };
  });

  return (
    <Animated.View
      style={[
        styles.card,
        { width, height, marginRight: GAP, borderColor: selected ? c.primary : colors.surfaceBorder, shadowColor: c.primary },
        tilt,
      ]}
    >
      <View style={{ height: previewH, overflow: 'hidden', borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg }}>
        <Canvas style={{ width, height: previewH }}>
          <Picture picture={preview} />
        </Canvas>
        {!owned && <View style={styles.lockedTint} />}
      </View>
      <View style={styles.cardBody}>
        <Text style={[styles.name, { color: c.primary, textShadowColor: c.primary }]}>{c.name}</Text>
        <Text style={styles.tagline}>{c.tagline}</Text>
        <View style={styles.swatches}>
          <View style={[styles.swatch, { backgroundColor: c.primary }]} />
          <View style={[styles.swatch, { backgroundColor: c.accent }]} />
        </View>
        <PriceButton
          price={owned ? null : c.price}
          label={owned ? (selected ? 'SELECTED' : 'SELECT') : undefined}
          affordable={owned || coins >= c.price}
          onBuy={() => {
            if (owned) {
              selectCharacter(c.id);
              return true;
            }
            return buyCharacter(c.id);
          }}
        />
      </View>
    </Animated.View>
  );
}

export default function Characters() {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const cardW = Math.min(320, screenW * 0.72);
  const cardH = Math.min(520, screenH * 0.66);
  const scrollX = useSharedValue(0);
  const selected = useProgressStore((s) => s.selectedCharacter);
  const [initialIndex] = useState(() => Math.max(0, CHARACTERS.findIndex((c) => c.id === selected)));
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  return (
    <ScreenBackground>
      <ScreenHeader title="RUNNERS" />
      <View style={styles.center}>
        <Animated.ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardW + GAP}
          decelerationRate="fast"
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentOffset={{ x: initialIndex * (cardW + GAP), y: 0 }}
          contentContainerStyle={{ paddingHorizontal: (screenW - cardW) / 2, alignItems: 'center' }}
        >
          {CHARACTERS.map((c, i) => (
            <Card key={c.id} c={c} index={i} width={cardW} height={cardH} scrollX={scrollX} />
          ))}
        </Animated.ScrollView>
        <Text style={styles.hint}>Swipe to browse · each runner leaves a different trail</Text>
      </View>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1.5,
    backgroundColor: colors.surface,
    shadowOpacity: 0.6,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  lockedTint: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(11, 11, 31, 0.55)' },
  cardBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, padding: spacing.md },
  name: {
    fontFamily: fonts.heading,
    fontSize: 26,
    letterSpacing: 4,
    textShadowRadius: 14,
    textShadowOffset: { width: 0, height: 0 },
  },
  tagline: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 13 },
  swatches: { flexDirection: 'row', gap: 6, marginVertical: 4 },
  swatch: { width: 22, height: 6, borderRadius: 3 },
  hint: {
    textAlign: 'center',
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: 12,
    marginTop: spacing.lg,
  },
});
