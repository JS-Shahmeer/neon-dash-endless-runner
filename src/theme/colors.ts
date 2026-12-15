/** Neon Dash palette. Every colour used in the game and UI comes from here. */
export const colors = {
  bgDeep: '#0B0B1F',
  bgTop: '#1A0B3D',
  cyan: '#00F0FF',
  pink: '#FF2E97',
  gold: '#FFD60A',
  green: '#39FF14',
  violet: '#7B2FFF',
  surface: 'rgba(28, 28, 58, 0.8)',
  surfaceBorder: '#00F0FF33',
  textPrimary: '#FFFFFF',
  textSecondary: '#A5A5C8',
} as const;

export const gradients = {
  cta: [colors.pink, colors.violet] as const,
  sky: [colors.bgTop, colors.bgDeep] as const,
};

export type ColorName = keyof typeof colors;

/** Glow colour of each power-up (pickup orb, player effect and HUD ring). */
export const powerUpColors = {
  magnet: '#B266FF',
  jetpack: '#FF8A00',
  multiplier: colors.gold,
  shield: colors.green,
  hoverboard: colors.cyan,
} as const;
