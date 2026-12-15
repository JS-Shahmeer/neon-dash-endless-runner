import type { Lane } from '../constants';

/** Track pickups; the hoverboard is not a pickup, it's bought and stored. */
export type PickupKind = 'magnet' | 'jetpack' | 'multiplier' | 'shield';
export type PowerUpKind = PickupKind | 'hoverboard';

export const PICKUP_KINDS: readonly PickupKind[] = ['magnet', 'jetpack', 'multiplier', 'shield'];

export type PowerUp = {
  active: boolean;
  kind: PickupKind;
  z: number;
  x: number;
};

export function createPowerUp(): PowerUp {
  return { active: false, kind: 'magnet', z: 0, x: 0 };
}

export function resetPowerUp(p: PowerUp, kind: PickupKind, lane: Lane, z: number): PowerUp {
  p.active = true;
  p.kind = kind;
  p.z = z;
  p.x = lane;
  return p;
}
