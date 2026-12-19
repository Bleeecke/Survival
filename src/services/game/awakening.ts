import { create } from 'zustand';

// Only Phaser advances this clock. No per-frame writes to the persisted game store.
export const useIntroClock = create(() => ({ ms: 0 }));
export const INTRO_MS = 9000;

export function awakeningFrame(ms: number) {
  function ease(start: number, end: number) {
    const p = Math.max(0, Math.min(1, (ms - start) / (end - start)));
    return p * p * (3 - 2 * p);
  }
  return {
    cover: 1 - ease(0, 1700),
    blur: 3 * (1 - ease(100, 2900)),
    closeup: 1 - ease(1700, INTRO_MS),
    rise: ease(3600, 7000),
    first: 1 - ease(2900, 3550),
    second: ease(3550, 4200) - ease(6800, 7700),
    vignette: 1 - ease(6500, INTRO_MS),
  };
}
