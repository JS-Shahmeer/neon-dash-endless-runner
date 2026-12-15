import type { Lane } from '../constants';

export type Coin = {
  active: boolean;
  z: number;
  /** Lane position (may become fractional while a magnet pulls it). */
  x: number;
  /** Height above the track. */
  y: number;
  /** Being pulled toward the runner by the magnet. */
  pulled: boolean;
};

export function createCoin(): Coin {
  return { active: false, z: 0, x: 0, y: 0, pulled: false };
}

export function resetCoin(c: Coin, lane: Lane | number, z: number, y: number): Coin {
  c.active = true;
  c.z = z;
  c.x = lane;
  c.y = y;
  c.pulled = false;
  return c;
}
