import type { Tile, WorldResource } from '../../types/world';
import { RESOURCE_TYPES } from '../../data/resources';
import { SeededRandom } from '../../utils/random';

const canopy = new Set(['wood', 'cacao_tree', 'exotic_fruit', 'breadfruit_tree', 'resin_tree', 'rubber_tree', 'bamboo']);
const forest = new Set(['dense_jungle', 'forest', 'sparse_forest']);
const wash = new Set(['driftwood', 'shells']);
const undergrowth = new Set(['pandanus', 'fern', 'mushroom', 'vine']);

// Truncated distance from each kind of water. The river attracts ferns and
// bamboo, but should never have a tideline of washed-up shells or coconuts.
function distanceToWater(tiles: Tile[][], river: boolean) {
  const width = tiles[0].length;
  const distance = new Uint8Array(width * tiles.length).fill(10);
  const queue: number[] = [];
  for (const row of tiles) for (const t of row) {
    if (t.type !== 'water' || (t.landscape === 'river' || t.landscape === 'falls') !== river) continue;
    const i = t.y * width + t.x;
    distance[i] = 0;
    queue.push(i);
  }
  for (let h=0; h<queue.length; h++) {
    const i = queue[h], d = distance[i] + 1;
    if (d >= 10) continue;
    for (const j of [i-width, i+width, i-1, i+1]) {
      if (distance[j] > d && Math.abs(j%width - i%width) <= 1) {
        distance[j] = d;
        queue.push(j);
      }
    }
  }
  return distance;
}

/** Run once on a newly generated map, before saving. Keep the island's resource
 * budgets and regeneration settings, but group plants by habitat and light. */
export function arrangeEcology(
  tiles: Tile[][], resources: WorldResource[], seed: number, sx: number, sy: number,
  density = resources.some(r => r.type === 'wood') ? 1 : 0,
): WorldResource[] {
  const w = tiles[0].length;
  const sea = distanceToWater(tiles, false), river = distanceToWater(tiles, true);
  const rng = new SeededRandom(seed % 233280);
  const ox = rng.nextInt(0, 1000), oy = rng.nextInt(0, 1000);
  const shade = new Float32Array(sea.length);
  const occupied = new Uint8Array(sea.length);
  const trunk = new Uint8Array(sea.length);
  const placed: WorldResource[] = [];
  const palms: WorldResource[] = [], plants: WorldResource[] = [], floor: WorldResource[] = [];
  const nuts: WorldResource[] = [];
  const coast: { tile: Tile; score: number }[] = [];
  const nearStart = (x:number,y:number) => Math.max(Math.abs(x-sx),Math.abs(y-sy));
  const open = (t?: Tile): t is Tile => !!t?.walkable && !t.isRamp && t.landscape!=='ford' && !occupied[t.y*w+t.x] && nearStart(t.x,t.y)>1;
  const put = (r: WorldResource, t: Tile, tree=false) => {
    placed.push(r.x===t.x && r.y===t.y ? r : {...r, x:t.x, y:t.y});
    occupied[t.y*w+t.x]=1;
    if (tree) trunk[t.y*w+t.x]=1;
  };
  const make = (type:string,t:Tile,q:number,max=q): WorldResource => ({
    type,x:t.x,y:t.y,id:'grove-'+type+'-'+t.x+'-'+t.y,
    quantity:q,maxQuantity:max,regenerationTime:RESOURCE_TYPES[type]?.regenerationTime,
  });
  const neighbor = (mask:Uint8Array,i:number) => mask[i-1] || mask[i+1] || mask[i-w] || mask[i+w];

  for (const row of tiles) for (const t of row) {
    const {x,y}=t, i=y*w+x;
    if (!t.walkable || t.isRamp) continue;
    // Broad glades broken up by smaller lobes at the tree line.
    shade[i]=.68*rng.perlin(ox+x,oy+y,13)+.32*rng.perlin(oy+x,ox+y,5);
    if (sea[i]<2 || sea[i]>9 || t.elevation!==1 || t.landscape==='rock' || nearStart(x,y)<4) continue;
    const nursery = nearStart(x,y)<8 && Math.abs(x-sx)>3 && y<=sy;
    const score = shade[i] + rng.next()*.42 - Math.abs(sea[i]-4)*.085
      + (nursery ? 2 - .18*Math.abs(y-sy+1) - .12*Math.abs(Math.abs(x-sx)-5) : 0);
    coast.push({tile:t,score});
  }

  const rocks=new Uint8Array(sea.length);
  for (const r of resources) {
    // Mineral clusters can otherwise seal the whole lip of a high pass.
    if(r.type==='stone' && nearStart(r.x,r.y)>10 && !r.id.startsWith('dev-ore-')){
      const i=r.y*w+r.x;
      if(neighbor(rocks,i)||tiles[r.y][r.x].isRamp || shade[i]<.37 ||
        [tiles[r.y+1]?.[r.x],tiles[r.y-1]?.[r.x],tiles[r.y][r.x+1],tiles[r.y][r.x-1]].some(t=>t?.isRamp)) continue;
      rocks[i]=1;
    }
    if (tiles[r.y][r.x].landscape==='ford' && !r.id.startsWith('dev-ore-')) continue;
    if (r.type==='palm_tree') palms.push(r);
    else if (r.type==='coconut') nuts.push(r);
    else if (canopy.has(r.type)) plants.push(r);
    else if (undergrowth.has(r.type) || wash.has(r.type)) floor.push(r);
    else put(r,tiles[r.y][r.x],r.type==='large_tree' || r.type==='banyan_tree');
  }

  // Palms grow in loose arcs behind the high-water mark. Leave a gap
  // between trunks for walking and a clear view over the landing area.
  const palmsAt: Tile[]=[];
  coast.sort((a,b)=>b.score-a.score);
  for (const {tile:t} of coast) {
    if (!palms.length) break;
    const i=t.y*w+t.x;
    if (!open(t) || neighbor(trunk,i) || trunk[i-w-1] || trunk[i-w+1] || trunk[i+w-1] || trunk[i+w+1]) continue;
    if (nearStart(t.x,t.y)<8 && palmsAt.length>=4) continue;
    put(palms.pop()!,t,true);
    palmsAt.push(t);
  }
  for (let n=0;n<nuts.length;n++) {
    const r=nuts[n], p=palmsAt.length ? palmsAt[n%palmsAt.length] : undefined;
    const t=p && tiles[p.y+rng.nextInt(0,1)]?.[p.x+rng.nextInt(-1,1)];
    if (open(t) && t.landscape!=='rock') put(r,t);
    else if (open(tiles[r.y][r.x])) put(r,tiles[r.y][r.x]);
  }

  // Move locally, retaining distinct stands of rubber, cacao and bamboo.
  // Leave the approach to both ends of a ramp free of trunks.
  function plantable(t?:Tile): t is Tile {
    if (!open(t) || t.landscape==='rock' || nearStart(t.x,t.y)<4 || !forest.has(t.type)) return false;
    const {x,y}=t;
    if(river[y*w+x]<3 && river[(y-1)*w+x]<3)return false;
    return !neighbor(trunk,y*w+x) && !tiles[y-1]?.[x]?.isRamp && !tiles[y+1]?.[x]?.isRamp &&
      !tiles[y][x-1]?.isRamp && !tiles[y][x+1]?.isRamp;
  }
  for (const r of [...plants,...floor]) {
    const tree=canopy.has(r.type);
    let best:Tile|undefined, score=-Infinity;
    for (let n=0;n<12;n++) {
      const t=tiles[r.y+(n?rng.nextInt(-4,4):0)]?.[r.x+(n?rng.nextInt(-4,4):0)];
      if (!open(t) || (tree && !plantable(t))) continue;
      const i=t.y*w+t.x;
      let rank=shade[i]+rng.next()*.16;
      if (wash.has(r.type)) {
        if (t.type!=='beach') continue;
        rank-=sea[i]*.4;
      } else {
        if (t.type!==tiles[r.y][r.x].type && !forest.has(t.type)) continue;
        if (r.type==='fern' || r.type==='bamboo') rank+=.65/(1+river[i]);
        if (!tree && neighbor(trunk,i)) rank+=.35;
      }
      if (rank>score) { score=rank; best=t; }
    }
    if (best) put(r,best,tree);
  }

  // Restore closed canopy on the wet side of the ridge. Small riverbank
  // ferns provide a visual transition from bare stone to rainforest.
  if (density>0) {
    for (const row of tiles) for (const t of row) {
      if (!open(t) || t.landscape==='rock') continue;
      const i=t.y*w+t.x;
      if (river[i]<=2 && rng.next()<.23*density) put(make('fern',t,1),t);
      else if (t.type==='dense_jungle' && shade[i]>.47 && rng.next()<.23*density && plantable(t)) {
        put(make('wood',t,rng.nextInt(1,3),3),t,true);
      }
    }
    // Storm debris supplies sticks even when the nearest woodland is inland.
    const landing=coast.filter(({tile:t})=>t.type==='beach' && nearStart(t.x,t.y)<=7 && open(t));
    const nearbySticks=placed.filter(r=>r.type==='sticks' && nearStart(r.x,r.y)<=7);
    for (const type of ['driftwood',...Array(Math.max(0,2-nearbySticks.length)).fill('sticks')]) {
      if (!landing.length) break;
      const {tile}=landing.splice(rng.nextInt(0,landing.length-1),1)[0];
      put(make(type,tile,type==='sticks'?3:1),tile);
    }
  }
  // A canopy can overhang the river by several tiles. Keep the crossing
  // visible and leave room to step onto the banks in both directions.
  const approach=new Uint8Array(w*tiles.length);
  for(const row of tiles)for(const t of row){
    if(t.landscape!=='ford' && t.landscape!=='falls') continue;
    for(let y=t.y-1;y<=t.y+5;y++)for(let x=t.x-3;x<=t.x+3;x++)approach[y*w+x]=1;
  }
  return placed.filter(r=>{
    if(r.id.startsWith('dev-ore-'))return true;
    const t=tiles[r.y][r.x];
    if(['stone','iron_ore','obsidian','granite'].includes(r.type)){
      const {x,y}=t;
      if(t.isRamp || t.landscape==='rock' || tiles[y-1]?.[x]?.isRamp || tiles[y+1]?.[x]?.isRamp ||
        tiles[y][x-1]?.isRamp || tiles[y][x+1]?.isRamp)return false;
    }
    return !approach[r.y*w+r.x] || !(canopy.has(r.type) || ['vine','banyan_tree','large_tree','palm_tree','stone'].includes(r.type));
  });
}
