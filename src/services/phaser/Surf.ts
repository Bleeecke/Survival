import type Phaser from 'phaser';
import type { Tile } from '../../types/world';
import { artHash, isLowShore } from './TerrainArt';
import { musicManager } from '../MusicManager';
import { IslandSurface } from './IslandSurface';

const adjacent = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** A single swell drives shoreline foam and the filtered surf noise. */
export class Surf {
  readonly surface = new IslandSurface();
  private time = 0;
  private nextFrame = 0;
  private noise?: AudioBufferSourceNode;
  private filter?: BiquadFilterNode;
  private level?: GainNode;

  update(g: Phaser.GameObjects.Graphics, tiles: Tile[][], size: number, px: number, py: number, delta: number) {
    this.time += delta;
    if (this.time < this.nextFrame) return;
    this.nextFrame = this.time + 50;
    g.clear();
    const t = this.time / 1000;
    const phase = t * 1.18 + Math.sin(t * 0.51) * 0.65;
    const textured = this.surface.drawFoam(g, phase);
    let distance = 12;
    for (let y = py - 12; y <= py + 12; y++) {
      for (let x = px - 12; x <= px + 12; x++) {
        const tile = tiles[y]?.[x];
        if (tile?.type !== 'water') continue;
        distance = Math.min(distance, Math.hypot(x - px, y - py));
        const seed = artHash(x, y);
        const light = Math.max(0, Math.sin(t * 1.9 + seed % 31)) ** 4;
        if (light > 0.03) {
          const u = x * size + 8 + seed % 16 + Math.sin(phase + y) * 3;
          const v = y * size + 5 + (seed >>> 8) % 22;
          g.fillStyle(0xd0ffff, light * 0.48);
          g.fillEllipse(u, v, 3 + light * 7, 1.4);
          g.fillEllipse(u - 3, v + 3, 4, 1);
        }
        if (textured) continue;
        for (const [dx, dy] of adjacent) {
          if (!isLowShore(tile, tiles[y + dy]?.[x + dx])) continue;
          const cx = (x + 0.5 + dx * 0.5) * size;
          const cy = (y + 0.5 + dy * 0.5) * size;
          for (let i = -size / 2 + 2; i < size / 2; i += 4) {
            const u = cx + dy * i, v = cy + dx * i;
            const wave = 0.5 + 0.5 * Math.sin(phase + Math.sin((u + v) / 43) * 0.85);
            const depth = wave * 9 - 5 + Math.sin((u + v) / 5 + t);
            g.lineStyle(4.2, 0x84e3cf, 0.22);
            g.lineBetween(u - dx * 7, v - dy * 7, u + dx * depth, v + dy * depth);
            g.fillStyle(0xecffef, 0.18 + wave * 0.55);
            g.fillEllipse(u + dx * depth, v + dy * depth, dx ? 1.6 : 4.5, dy ? 1.6 : 4.5);
          }
        }
      }
    }
    this.mix(Math.max(0, 1 - distance / 11), 0.5 + 0.5 * Math.sin(phase));
  }

  private mix(near: number, swell: number) {
    if (!near && !this.noise) return;
    const output = musicManager.effects;
    if (!output) return;
    const ctx = output.context;
    if (!this.noise) {
      const buffer = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
      for (let channel = 0; channel < 2; channel++) {
        const data = buffer.getChannelData(channel);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      this.noise = ctx.createBufferSource();
      this.noise.buffer = buffer;
      this.noise.loop = true;
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.Q.value = -4;
      this.level = ctx.createGain();
      this.level.gain.value = 0;
      this.noise.connect(this.filter).connect(this.level).connect(output);
      this.noise.start();
    }
    this.filter?.frequency.setTargetAtTime(340 + swell ** 2 * 1600, ctx.currentTime, 0.28);
    this.level?.gain.setTargetAtTime(near * (0.13 + swell * 0.22), ctx.currentTime, 0.4);
  }

  quiet() {
    if (this.level) this.level.gain.setTargetAtTime(0, this.level.context.currentTime, 0.08);
  }

  destroy() {
    this.noise?.stop();
    this.level?.disconnect();
  }
}
