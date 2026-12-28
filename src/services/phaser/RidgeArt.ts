import { collectCliffEdges, connectCliffEdges } from './CliffArt';
import type { Tile } from '../../types/world';
import { paintBasalt } from './Basalt';
import { artHash } from './TerrainArt';

// Fade the earth into grass at the head and foot of every incline.
const prepared = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
function softened(source: HTMLImageElement) {
  const cached = prepared.get(source);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = source.naturalWidth;
  canvas.height = source.naturalHeight;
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
  const channel = (tile:Tile) => tile.landscape==='river' || tile.landscape==='falls' || tile.landscape==='ford';
  const edges = collectCliffEdges(tiles, x-3, y-3, x+span+2, y+span+2).filter(edge => {
    const [nx,ny] = normals[edge.side];
    return !channel(tiles[edge.y][edge.x]) && !channel(tiles[edge.y+ny][edge.x+nx]);
  });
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
    const seed=artHash(e.x,e.y,e.side);
    const rocky=e.elevation>=3 || tiles[e.y+ny][e.x+nx].landscape==='rock' || e.difference>1;
    const depth=(ny===1 ? 36 : ny===-1 ? 22 : 29) + (rocky ? 16 : 0) + Math.min(e.difference-1,2)*5 + seed%8;
    return {e,mx,my,nx,ny,angle,seed,depth,rocky};
  });
  // Lay down all contact shadows first. The foot of one column must never
  // darken the crown of the next. Light enters from the upper left.
  for(const {e,mx,my,nx,ny,angle,depth} of local){
    if(e.ramp)continue;
    ctx.save();
    ctx.translate(mx+nx*7+4,my+ny*6+5);
    ctx.rotate(angle);
    ctx.scale(size,depth*.62);
    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'#1c1521be');
    shade.addColorStop(.59,'#221b2559');
    shade.addColorStop(1,'#23192900');
    ctx.fillStyle=shade;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  for(const {e,mx,my,nx,ny,angle,seed,depth,rocky} of local){
    if(e.ramp)continue;
    const length=size*(1.55+(seed%7)*.044);
    ctx.save();
    ctx.translate(mx+nx*3+seed%9-4,my+ny*4+seed%5-2);
    // Keep pillars upright in the projected view even around east/west bends.
    const slope=angle-Math.round(angle/Math.PI)*Math.PI;
    ctx.rotate(slope*(nx ? .07 : .31) + ((seed%17)-8)*.011);
    if(ny===1 && (rocky || seed%3)){
      paintBasalt(ctx,source,seed,length,depth);
    }else{
      const w=nx ? depth*(.92+seed%5*.055) : length;
      const h=nx ? length*1.08 : depth;
      if(seed%2) ctx.scale(-1,1);
      if(rocky && nx)paintBasalt(ctx,source,seed,w,h*.97);
      ctx.drawImage(atlas,seed%3 ? 630 : 0,153,622,292,-w/2,-h/2,w,rocky && nx ? h*(.51+seed%7*.06) : h);
    }
    ctx.restore();
    // Scatter talus and mossy rocks at irregular intervals, independently of
    // the orientation of the wall, so rocks always sit on the ground.
    if(ny===1 || (nx && rocky)){
      const w=30+(seed%17);
      const h=12+seed%9;
      ctx.save();
      ctx.translate(mx+nx*4,my+depth*.39);
      if(seed%2)ctx.scale(-1,1);
      ctx.drawImage(atlas,seed%3===0 ? 0 : 630,153,622,292,-w/2,-h*.64,w,h);
      ctx.restore();
    }
    if(ny===1 && seed%4){
      const width=15+(seed%17);
      ctx.drawImage(atlas,702,735,466,377,mx-width*.6,my-depth*.42,width,width*.56);
    }
    const count=2+seed%3;
    for(let i=0;i<count;i++){
      const h=artHash(e.x,e.y,13+i);
      const along=h%31-15;
      const out=depth*.29+(h%5);
      const r=i===0?15+h%13:5+h%9;
      const baseX=mx+nx*out+ny*along-r/2;
      const baseY=my+ny*out-nx*along-r*.44;
      ctx.drawImage(atlas,702,735,466,377,baseX,baseY,r,r*.79);
    }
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
    const length = bend && !left && !right ? 48 : 88;
    ctx.globalAlpha=length===48 ? .62 : .94;
    // Gently bow single tracks towards the open ground. Keep the centre
    // of the crossing aligned with its tile and paired tracks flush.
    const bendAmount=left || right || bend ? 0 : (seed%2?1:-1)*5;
    const strips=bendAmount ? 24 : 1;
    for(let strip=0;strip<strips;strip++){
      const t=strip/strips;
      const offset=Math.sin((t-.5)*Math.PI*2)*bendAmount;
      ctx.drawImage(atlas,sx,628+t*624,end-sx,624/strips,
        offset-w,(t-.5)*length,size,length/strips+.3);
    }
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
