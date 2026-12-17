import { describe, expect, it } from '@jest/globals';
import { ChunkGenerator, type RowSpec } from '../chunkGenerator';
import { isPassableInLane } from '../entities/Obstacle';
import { createRng } from '../rng';

function generate(seed: number, rows: number) {
  const gen = new ChunkGenerator(createRng(seed), 40);
  const out: RowSpec[] = [];
  for (let i = 0; i < rows; i++) {
    const difficulty = Math.min(1, i / 300);
    out.push(gen.nextRow(16 + 20 * difficulty, difficulty));
  }
  return out;
}

describe('ChunkGenerator', () => {
  const seeds = [1, 7, 42, 1234, 99999, 31337];

  it.each(seeds)('always leaves an escapable safe lane (seed %i)', (seed) => {
    const rows = generate(seed, 2000);
    let prev: RowSpec | null = null;
    for (const row of rows) {
      const safeCell = row.cells[row.safeLane + 1];
      // safe cell is empty, or something you can jump/slide past
      expect(safeCell === null || isPassableInLane(safeCell)).toBe(true);
      if (prev) {
        // the safe lane never jumps two lanes at once
        expect(Math.abs(row.safeLane - prev.safeLane)).toBeLessThanOrEqual(1);
        // entering a new lane: the cell you arrive in is empty
        if (row.safeLane !== prev.safeLane) expect(safeCell).toBeNull();
        // never two jump/slide obstacles back to back in the safe lane
        if (prev.cells[prev.safeLane + 1] !== null && row.safeLane === prev.safeLane) {
          expect(safeCell).toBeNull();
        }
        expect(row.z).toBeGreaterThan(prev.z);
      }
      prev = row;
    }
  });

  it('produces every obstacle type', () => {
    const kinds = new Set(generate(5, 1500).flatMap((r) => r.cells.filter(Boolean)));
    expect([...kinds].sort()).toEqual(['block', 'drone', 'high', 'laser', 'laserLow', 'low']);
  });

  it('is deterministic for a seed', () => {
    expect(generate(77, 200)).toEqual(generate(77, 200));
  });
});
