import {
  Orbitron_500Medium,
  Orbitron_700Bold,
  Orbitron_900Black,
} from '@expo-google-fonts/orbitron';
import { Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';

/** Font map handed to expo-font's useFonts in the root layout. */
export const fontAssets = {
  Orbitron_500Medium,
  Orbitron_700Bold,
  Orbitron_900Black,
  Inter_400Regular,
  Inter_600SemiBold,
};

export const fonts = {
  heading: 'Orbitron_900Black',
  headingBold: 'Orbitron_700Bold',
  headingMedium: 'Orbitron_500Medium',
  body: 'Inter_400Regular',
  bodyBold: 'Inter_600SemiBold',
} as const;

export const fontSizes = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 28,
  xxl: 40,
  hero: 56,
} as const;
