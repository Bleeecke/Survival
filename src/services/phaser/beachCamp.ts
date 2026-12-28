import { WorldGenerator } from './WorldGenerator';

// A regular, saveable island with an equipped beach camp for visual playtesting.
export function beachCamp(hillside = false, harvest = false) {
  const world = new WorldGenerator(2).generate(2026);
  world.spawnX = 81;
  world.spawnY = 207;
  world.resources = world.resources.filter(r => Math.abs(r.x-81)>8 || Math.abs(r.y-207)>6);
  function resource(type: string, dx: number, dy: number, quantity = 1) {
    world.resources.push({ id: `strand-${dx}-${dy}`, type, x:81+dx, y:207+dy, quantity, maxQuantity:quantity });
  }
  resource('palm_tree',-5,-1,3);
  resource('palm_tree',-8,-2,2);
  resource('palm_tree',5,5,3);
  resource('palm_tree',7,-1,1);
  resource('palm_tree',-4,-4,3);
  resource('sticks',3,-1,2);
  resource('coconut',1,-1,2);
  resource('flint',harvest ? -6 : -4,0);
  resource('pebbles',2,3);
  resource('berry_bush',5,0,3);
  resource('bamboo',4,-3,3);
  resource('herbs',-4,-2);
  resource('fern',4,1);
  resource('stone',5,2,3);
  resource('fern',6,2);
  for (const [x,y] of [[-7,-3],[-5,-4],[-3,-5],[-1,-5],[1,-5],[3,-5],[5,-4],[7,-3],[8,0],[7,3],[9,6]]) {
    resource(x === 8 ? 'banyan_tree' : x%3 === 0 ? 'exotic_fruit' : 'wood',x,y,3);
    resource(x%3 ? 'fern' : 'pandanus',x,y+1);
  }
  const health = { health:100, maxHealth:100 };
  world.structures.push(
    { id:'strand-dach', type:'palm_shelter', x:79, y:205, width:2, ...health },
    { id:'strand-feuer', type:'campfire', x:82, y:205, fuel:3, ...health },
    { id:'strand-tisch', type:'arbeitsplatz', x:84, y:205, ...health },
  );
  if (harvest && !hillside) {
    world.spawnX = 77;
    resource('exotic_fruit',-3,-1,3);
    resource('berry_bush',-5,0,3);
  }
  if (hillside) {
    world.spawnX = 97;
    world.spawnY = 205;
    world.resources = world.resources.filter(r => !(r.x === 98 && r.y === 204));
  }
  return world;
}
