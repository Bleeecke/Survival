import type { Tile, WorldState } from '../../types/world';
import { WORLD_CONFIG } from '../../data/worldConfig';

const size = WORLD_CONFIG.tileSize;
const foot = 5;
type Point = { x: number; y: number };
type Body = Point & { radius: number; half: number };
const trunks: Record<string,number> = {
  wood:7, palm_tree:6, bamboo:6, rubber_tree:7, resin_tree:7, large_tree:11,
  banyan_tree:12, vine_tree:9, cacao_tree:5, breadfruit_tree:7, exotic_fruit:5,
};
const minerals = new Set(['stone','granite','iron_ore','obsidian']);
const flat = new Set(['sleeping_spot','farm_plot','snare_trap']);

export function canCross(a: Tile | undefined, b: Tile | undefined) {
  if (!a || !b?.walkable) return false;
  const rise = b.elevation - a.elevation;
  return rise === 0 || rise === -1 || (rise === 1 && !!(a.isRamp || b.isRamp));
}

// World coordinates refer to the centre of the character's ground tile.
// Capsules follow trunks and building bases, leaving crowns and roofs clear.
export class GroundCollision {
  private buckets = new Map<number, Body[]>();
  private tiles: Tile[][] = [];

  rebuild(world: WorldState) {
    this.tiles = world.tileMap;
    this.buckets.clear();
    const add = (x: number,y: number,r: number,half=0) => {
      const body = { x, y, radius:r+foot, half };
      const reach = half + r + foot + 3;
      for (let j=Math.floor((y-reach)/size);j<=Math.floor((y+reach)/size);j++) {
        for (let i=Math.floor((x-reach)/size);i<=Math.floor((x+reach)/size);i++) {
          const key = j*world.width+i;
          const list = this.buckets.get(key) ?? [];
          list.push(body);
          this.buckets.set(key,list);
        }
      }
    };
    for (const r of world.resources) {
      const x=(r.x+.5)*size, y=(r.y+.5)*size;
      if (minerals.has(r.type)) {
        const scale = .47+.53*Math.min(1,r.quantity/Math.max(1,r.maxQuantity));
        add(x,y,10*scale,8*scale);
      } else if (r.type==='vine' && this.tiles[r.y]?.[r.x]?.type==='dense_jungle') {
        add(x,y,9);
      } else if (trunks[r.type] && (r.quantity>0 || r.type==='palm_tree' || r.type==='exotic_fruit')) {
        add(x,y+3,trunks[r.type]);
      }
    }
    for (const s of world.structures) {
      if (flat.has(s.type)) continue;
      const width=s.width ?? ({palm_shelter:2,wooden_shelter:3,log_cabin:4} as Record<string,number>)[s.type] ?? 1;
      const radius = s.type==='torch' ? 4 : s.type.includes('campfire') ? 10 : 11;
      const half = width>1 ? width*size/2-radius : /^(arbeitsplatz|workbench)$/.test(s.type) ? 10 : 0;
      add((s.x+width/2)*size,(s.y+.5)*size,radius,half);
    }
  }

  move(start: Point, dx: number, dy: number): Point {
    let {x,y}=start;
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/2));
    const at=(px:number,py:number)=>this.tiles[Math.floor(py/size)]?.[Math.floor(px/size)];
    for (let i=0;i<steps;i++) {
      const nearby=this.buckets.get(Math.floor(y/size)*this.tiles[0].length+Math.floor(x/size)) ?? [];
      let vx=dx/steps, vy=dy/steps;
      // Remove only the inward component. A save or a completed building
      // can start overlapped, in which case motion out must remain possible.
      for (const b of nearby) {
        const nx=x-Math.max(b.x-b.half,Math.min(x,b.x+b.half)), ny=y-b.y;
        const d=Math.hypot(nx,ny);
        if (!d || Math.hypot(nx+vx,ny+vy)>=b.radius) continue;
        const into=(nx*vx+ny*vy)/d;
        if (into<0) {
          vx-=nx/d*into;
          vy-=ny/d*into;
        }
      }
      const clear=(px:number,py:number)=>nearby.every(b=>{
        const gap=(u:number,v:number)=>Math.hypot(Math.max(0,Math.abs(u-b.x)-b.half),v-b.y);
        return gap(px,py)+1e-6>=Math.min(b.radius,gap(x,y));
      });
      const validX=(u:number)=>canCross(at(x,y),at(u+Math.sign(u-x)*foot,y)) && canCross(at(x,y),at(u,y));
      const validY=(u:number,v:number)=>canCross(at(u,y),at(u,v+Math.sign(v-y)*foot)) && canCross(at(u,y),at(u,v));
      const a=x+vx, b=y+vy;
      if (validX(a) && validY(a,b) && clear(a,b)) { x=a; y=b; }
      else if (validX(a) && clear(a,y)) x=a;
      else if (validY(x,b) && clear(x,b)) y=b;
    }
    return {x,y};
  }
}
