import { WorldGenerator } from './WorldGenerator';

// Start a separate save on the same island, without moving any in-game landmarks.
export function islandTour(place:string){
  const world=new WorldGenerator().generate(2026);
  const viewpoints:Record<string,[number,number]>={
    fall:[99,84], lagune:[193,100], pass:[45,99], furt:[90,95], klippe:[108,19],
  };
  if(!Object.hasOwn(viewpoints,place))return world;
  const [x,y]=viewpoints[place];
  const occupied=new Set(world.resources.map(r=>r.y*world.width+r.x));
  const trees=world.resources.filter(r=>['wood','bamboo','large_tree','banyan_tree','palm_tree','exotic_fruit'].includes(r.type));
  let best=Infinity;
  for(const row of world.tileMap)for(const t of row){
    if(!t.walkable||occupied.has(t.y*world.width+t.x))continue;
    const score=Math.hypot(x-t.x,y-t.y)+(place==='pass'&&!t.isRamp?30:0);
    if(score>=best || trees.some(r=>Math.abs(r.x-t.x)<1.2 && r.y>t.y && r.y-t.y<3))continue;
    best=score;world.spawnX=t.x;world.spawnY=t.y;
  }
  return world;
}
