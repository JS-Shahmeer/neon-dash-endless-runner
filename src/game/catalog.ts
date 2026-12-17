import { colors } from '../theme/colors';
import { MAX_UPGRADE_LEVEL } from './constants';
import type { UpgradeLevels } from './engine';

export type CharacterId = 'volt' | 'blaze' | 'viper' | 'nova';

export type Character = {
  id: CharacterId;
  name: string;
  tagline: string;
  /** Visor, suit trim and light trail. */
  primary: string;
  /** Backpack thruster. */
  accent: string;
  price: number;
};

/** Four original runners; they differ in colours and trail. */
export const CHARACTERS: readonly Character[] = [
  { id: 'volt', name: 'VOLT', tagline: 'The original night runner', primary: colors.cyan, accent: colors.pink, price: 0 },
  { id: 'blaze', name: 'BLAZE', tagline: 'Leaves the street on fire', primary: '#FF8A00', accent: colors.cyan, price: 400 },
  { id: 'viper', name: 'VIPER', tagline: 'Toxic-green trail, zero fear', primary: colors.green, accent: colors.violet, price: 1200 },
  { id: 'nova', name: 'NOVA', tagline: 'Born from a dying star', primary: colors.pink, accent: colors.gold, price: 2500 },
];

export function getCharacter(id: string): Character {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export type UpgradeKind = keyof UpgradeLevels;

export const UPGRADES: readonly { kind: UpgradeKind; name: string; blurb: string }[] = [
  { kind: 'magnet', name: 'MAGNET', blurb: 'Pulls in coins from every lane' },
  { kind: 'jetpack', name: 'JETPACK', blurb: 'Fly over everything on a sky coin trail' },
  { kind: 'multiplier', name: '2X MULTIPLIER', blurb: 'Doubles score and coins' },
];

/** Cost to go from `level` to `level + 1`; null when maxed. */
// tuned so a full upgrade track takes a few dozen runs, not a hundred
const UPGRADE_COSTS = [100, 200, 400, 800, 1500];
export function upgradeCost(level: number): number | null {
  return level >= MAX_UPGRADE_LEVEL ? null : UPGRADE_COSTS[level];
}

export const HOVERBOARD_PRICE = 120;
