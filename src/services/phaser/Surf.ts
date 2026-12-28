import { cascade, fallsHead, stream } from './IslandShore';
import type Phaser from 'phaser';
import type { Tile } from '../../types/world';
import { artHash, isLowShore } from './TerrainArt';
import { IslandSurface } from './IslandSurface';

const adjacent = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** A single swell drives shoreline foam and the shoreline distance mix. */
export class Surf {
  readonly surface = new IslandSurface();
  private time = 0;
  private nextFrame = 0;
  proximity = 0;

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
        const seed = artHash(x, y);
        if (stream(tile)) {
          if (fallsHead(tiles,x,y)) cascade(g,x,y,size,t);
          if (tile.landscape === 'river') {
            const f = (t*.74+(seed%137)/137)%1;
            const u=(x+.16+(seed%67)*.01)*size, v=(y+f)*size;
            g.lineStyle(.85,0xb8fffb,.35*Math.sin(f*Math.PI));
            g.lineBetween(u,v,u+Math.sin(y+f)*1.5,v+size*.22);
          }
          continue;
        }
        distance = Math.min(distance, Math.hypot(x - px, y - py));
        if (tile.landscape === 'reef') {
          const f=(t*.36+Math.sin(y*.56)*.15+(seed%23)/100+1)%1;
          const u=(x+.8-f*.6)*size, v=(y+.5)*size;
          g.lineStyle(1.35,0xd7fffd,.47*Math.sin(f*Math.PI));
          g.lineBetween(u,v-size*.35,u+2,v+size*.35);
        }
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
    this.proximity = Math.max(0, 1 - distance / 11);
  }
}
