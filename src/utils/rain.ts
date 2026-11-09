import { DAY_DURATION_MS } from '../data/worldConfig';

export type RainType = 'drizzle' | 'shower' | 'rain' | 'downpour' | 'storm' | 'long_rain';
export interface RainEvent { type: RainType; start: number; end: number }

// In-game hours, independent of the simulation tick frequency.
export const RAIN_HOURS: Record<RainType, readonly [number, number]> = {
  drizzle: [0.5, 3], shower: [0.25, 1.5], rain: [1, 8],
  downpour: [1 / 6, 0.75], storm: [0.5, 6], long_rain: [12, 72],
};

export function randomRainDuration(type: RainType): number {
  const [min, max] = RAIN_HOURS[type];
  return (min + Math.random() * (max - min)) * DAY_DURATION_MS / 24;
}

export function nextRainTime(after: number): number {
  // Continuous interval permits any clock time, including overnight.
  return after + (2 + Math.random() * 4) * DAY_DURATION_MS;
}
