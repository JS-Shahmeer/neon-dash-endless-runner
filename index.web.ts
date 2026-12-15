// Web preview only: CanvasKit (Skia as wasm) must load before any app module
// touches Skia. Run `npm run web:setup` once to copy canvaskit.wasm into /public.
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

LoadSkiaWeb({ locateFile: () => '/canvaskit.wasm' }).then(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('expo-router/entry');
});
