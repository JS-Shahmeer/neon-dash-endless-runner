# NEON DASH

A synthwave endless runner for Android and iOS, built with Expo, React Native Skia and Reanimated.
Three lanes, a neon night city, and a runner who never stops.

## Get the APK

Every push builds an installable APK with GitHub Actions.

- **Latest from `main`:** open the repo's **Releases** page on your phone and download the newest `.apk`.
- **Any branch:** open the **Actions** tab → the latest *Android APK* run → download the artifact (a zip with the `.apk` inside).

Android will ask you to allow installing apps from your browser the first time.

## Controls

| Swipe | Action |
| --- | --- |
| ← / → | switch lane |
| ↑ | jump (over low barriers) |
| ↓ | slide (under high gates); in the air it slams you down |

Double-tap activates a stored hoverboard (survives one crash).

Pickups on the track: **magnet** (pulls coins from every lane), **jetpack** (fly over everything along a sky
coin trail), **2x** (doubles score and coins), **shield** (absorbs one crash). After a crash you can revive once
per run for 50 coins.

Full-height blocks and drones can only be dodged by changing lanes. Drones glide into a new lane while still far away and mark the lane they're heading for.

## Develop

```bash
npm install
npm test            # engine tests (fairness bot, collisions, generator)
npm run typecheck
npx expo run:android   # needs Android Studio; Skia/Reanimated need a dev build, not Expo Go
```

Browser preview (handy for checking visuals; the real target is the APK):

```bash
npm run web:setup   # copies canvaskit.wasm into public/ once
npm run web
```

## Layout

```
app/                 Expo Router screens (Splash, Home, Game, Shop, Characters, Missions, Settings)
src/game/            engine: loop, collision, chunk generator, pooling (pure TS, tested)
src/game/entities/   Player, Obstacle
src/game/render/     Skia renderer: projection, paints, GameRenderer
src/components/      NeonButton, GlassCard
src/store/           zustand stores (game, progress, settings) persisted with AsyncStorage
src/theme/           colours, typography, spacing tokens
```

The simulation and the Skia picture recording run on the JS thread once per animation frame. The finished
`SkPicture` is passed to the UI thread through a Reanimated shared value, so React does not re-render
during play. Obstacles come from a fixed object pool.

## Roadmap

1. Playable runner + APK pipeline ✓
2. Coins, score multiplier, revive, pause blur, power-ups ✓
3. Splash, Home, Shop, Characters, Missions, Settings with local saves ✓
4. Polish: parallax city, particles, speed lines, near-miss slow-mo, music and sound effects, neon app icon ✓
5. Performance pass (no per-frame blur filters, cached background, isolated HUD) ✓
6. Content: boss drone with laser volleys, neon tunnels, weekly challenges, tuned speed curve and prices ✓
7. First-run tutorial, auto-pause in background, run stats and lifetime records ✓

## Placeholder audio and icons

Sounds in `src/assets/sounds/` are synthesised by `python3 scripts/generate-audio.py`, and the app icon and
splash by `python3 scripts/generate-icons.py`. To use real assets, drop files with the same names over them.
