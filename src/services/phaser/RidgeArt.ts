import { collectCliffEdges, connectCliffEdges } from './CliffArt';
import type { Tile } from '../../types/world';
import { artHash } from './TerrainArt';

// Fade the earth into grass at the head and foot of every incline.
const prepared = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
function softened(source: HTMLImageElement) {
  const cached = prepared.get(source);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(source,0,0);
  ctx.beginPath();
  ctx.rect(0,628,625,626);
  ctx.clip();
  ctx.globalCompositeOperation = 'destination-in';
  const fade = ctx.createLinearGradient(0,628,0,1252);
  fade.addColorStop(0,'#0000');
  fade.addColorStop(.29,'#000');
  fade.addColorStop(.68,'#000');
  fade.addColorStop(1,'#0000');
  ctx.fillStyle = fade;
  ctx.fillRect(0,628,625,626);
  prepared.set(source,canvas);
  return canvas;
}

const normals = [[0,-1],[1,0],[0,1],[-1,0]] as const;

// Work in world coordinates with a halo so each cached patch paints the same
// stones, shadows and path shoulders at seams, independent of the camera.
export function paintRidges(ctx: CanvasRenderingContext2D, source: HTMLImageElement,
  tiles: Tile[][], x: number, y: number, span: number, size: number, scale: number) {
  const edges = collectCliffEdges(tiles, x-2, y-2, x+span+1, y+span+1);
  if (!edges.length) return;
  const atlas = softened(source);
  ctx.save();
  ctx.setTransform(scale,0,0,scale,1-x*size*scale,1-y*size*scale);
  const { previous, next } = connectCliffEdges(edges,size);
  const local = edges.map((e,i) => {
    const [nx,ny] = normals[e.side];
    const mx = (e.x+.5+nx*.5)*size, my = (e.y+.5+ny*.5)*size;
    // Average adjacent face normals to round one-tile stair steps.
    let vx = nx*1.6, vy = ny*1.6;
    for (const neighbor of [edges[previous[i]],edges[next[i]]]) {
      if (!neighbor || neighbor.ramp) continue;
      const [dx,dy] = normals[neighbor.side];
      vx += dx;
      vy += dy;
    }
    const angle = Math.atan2(-vx,vy);
    return {e,mx,my,nx,ny,angle,seed:artHash(e.x,e.y,e.side)};
  });
  for (const {e,mx,my,nx,ny,angle,seed} of local) {
    if (e.ramp) continue;
    const depth = 25 + Math.min(e.difference-1,2)*5 + seed%9;
    ctx.save();
    ctx.translate(mx + nx*4, my + ny*4);
    ctx.rotate(angle - Math.round(angle/Math.PI)*Math.PI + ((seed%17)-8)*.018);
    if (seed&4) ctx.scale(-1,1);
    ctx.shadowColor='#20140891';
    ctx.shadowBlur=scale*3;
    ctx.shadowOffsetY=scale*(2 + ny*3);
    ctx.shadowOffsetX=scale*(1 + nx*3);
    const rough = seed%3===0 || e.side===0 || !!nx;
    const length = size*(1.36+(seed%7)*.035);
    ctx.drawImage(atlas,rough?630:0,153,622,292,-length/2,-depth/2,length,depth);
    if (seed%3 || nx) {
      ctx.shadowBlur = 0;
      const r = 11 + seed%14;
      ctx.drawImage(atlas,702,735,466,377,(seed%20)-20,depth*.04,r,r*.75);
    }
    ctx.restore();
  }
  // Path runs along the actual direction of travel. Blend paired openings
  // by drawing only the outside grass borders and scattering smaller stones.
  for (const {e,mx,my,nx,ny,seed} of local) {
    if (!e.ramp) continue;
    ctx.save();
    ctx.translate(mx,my);
    ctx.rotate(Math.atan2(-nx,ny));
    const left = e.joinsAfter, right = e.joinsBefore;
    const w = size/2;
    const sx = left?307:117, end = right?307:492;
    // At a bend a shared high tile can also lead to a perpendicular edge.
    const bend = local.some(p => p.e.ramp && p.e.x===e.x && p.e.y===e.y
      && p.e.side!==e.side && (p.e.joinsAfter || p.e.joinsBefore));
    const length = bend && !left && !right ? 48 : 76;
    ctx.globalAlpha=length===48 ? .62 : .94;
    ctx.drawImage(atlas,sx,628,end-sx,624,-w,-length/2,size,length);
    ctx.globalAlpha=1;
    for (const sign of [-1,1]) {
      if (sign<0?left:right) continue;
      const r=13+seed%5;
      ctx.drawImage(atlas,702,735,466,377,sign*(w+1)-r/2,-4,r,r*.79);
    }
    ctx.restore();
  }
  ctx.restore();
}
