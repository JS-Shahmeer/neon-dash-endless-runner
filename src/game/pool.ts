/**
 * Fixed-size object pool. Objects are allocated once up front and recycled,
 * so the game loop never allocates and never triggers GC stutter.
 */
export class Pool<T extends { active: boolean }> {
  readonly items: T[];

  constructor(size: number, factory: () => T) {
    this.items = Array.from({ length: size }, factory);
  }

  /** Returns an inactive object, or null when the pool is exhausted. */
  acquire(): T | null {
    for (let i = 0; i < this.items.length; i++) {
      if (!this.items[i].active) return this.items[i];
    }
    return null;
  }

  release(item: T) {
    item.active = false;
  }

  releaseAll() {
    for (let i = 0; i < this.items.length; i++) this.items[i].active = false;
  }

  activeCount(): number {
    let n = 0;
    for (let i = 0; i < this.items.length; i++) if (this.items[i].active) n++;
    return n;
  }
}
