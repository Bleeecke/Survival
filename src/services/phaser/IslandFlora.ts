import type Phaser from 'phaser';

// Each sheet is an original, transparent 1254 px render. Bounds include the
// outermost leaves. The root fraction anchors leaning trees to their own tile.
type Crop = [sheet: 'canopy' | 'trees' | 'items', x: number, y: number, width: number, height: number, root?: number];
const palm: Crop = ['canopy', 0, 9, 414, 605, 0.455];
const leaning: Crop = ['canopy', 429, 42, 438, 570, 0.19];
const bamboo: Crop = ['canopy', 872, 8, 382, 612];
const rainforest: Crop = ['canopy', 0, 645, 384, 566];
const banyan: Crop = ['canopy', 386, 638, 468, 573];
const mango: Crop = ['canopy', 856, 660, 398, 550, 0.53];
const flowers: Crop = ['trees', 0, 831, 411, 416];
const stones: Crop = ['trees', 823, 831, 431, 414];
const item = (index: number): Crop => ['items', (index % 4) * 313, Math.floor(index / 4) * 313, 313, 313];

type Art = { source: Crop; w: number; h: number; tree?: boolean; fruit?: string; mineral?: boolean };
const art: Record<string, Art> = {
  palm_tree: { source: palm, w: 119, h: 123, tree: true, fruit: '#ccbe3e' },
  wood: { source: rainforest, w: 93, h: 106, tree: true },
  rubber_tree: { source: mango, w: 77, h: 103, tree: true },
  resin_tree: { source: rainforest, w: 86, h: 105, tree: true },
  vine_tree: { source: banyan, w: 147, h: 142, tree: true },
  large_tree: { source: rainforest, w: 234, h: 248, tree: true },
  banyan_tree: { source: banyan, w: 248, h: 226, tree: true },
  breadfruit_tree: { source: mango, w: 83, h: 89, tree: true, fruit: '#e1d557' },
  cacao_tree: { source: mango, w: 58, h: 70, tree: true, fruit: '#db734c' },
  exotic_fruit: { source: mango, w: 80, h: 89, tree: true, fruit: '#ff9732' },
  pandanus: { source: flowers, w: 56, h: 49 },
  bamboo: { source: bamboo, w: 57, h: 98, tree: true },
  stone: { source: stones, w: 61, h: 46, mineral: true },
  granite: { source: item(12), w: 54, h: 42, mineral: true },
  iron_ore: { source: item(13), w: 51, h: 39, mineral: true },
  obsidian: { source: item(14), w: 49, h: 38, mineral: true },
  coconut: { source: item(0), w: 13, h: 13 },
  sticks: { source: item(1), w: 26, h: 16 },
  pebbles: { source: item(2), w: 19, h: 13 },
  flint: { source: item(3), w: 16, h: 14 },
  palm_leaf: { source: item(4), w: 27, h: 19 },
  driftwood: { source: item(5), w: 36, h: 22 },
  shells: { source: item(6), w: 18, h: 13 },
  fiber: { source: item(7), w: 20, h: 14 },
  fern: { source: item(8), w: 43, h: 31 },
  berry_bush: { source: item(9), w: 42, h: 34, fruit: '#ef3550' },
  mushroom: { source: item(10), w: 20, h: 17 },
  herbs: { source: item(11), w: 23, h: 20 },
  coconut_shell: { source: item(15), w: 14, h: 10 },
};

export function preloadFlora(scene: Phaser.Scene) {
  for (const id of ['canopy', 'trees', 'items']) {
    scene.load.image('flora-' + id, './island/flora/' + id + '.webp');
  }
}

// Anchors on the actual branches, in fractions of the source crop. Keep
// their order stable so picking a fruit never moves its neighbours.
const clusters = [
  [[.36,.40,1.04],[.69,.44,.91],[.27,.33,.84],[.58,.22,.85]],
  [[.63,.32,1],[.28,.45,.86],[.71,.4,.92],[.44,.24,.89]],
  [[.47,.47,1.02],[.2,.35,.92],[.68,.29,.88],[.56,.42,.8]],
];
const berries = [
  [[.31,.53,1],[.66,.35,.87],[.72,.62,.94],[.43,.3,.76]],
  [[.48,.57,.97],[.69,.42,.88],[.3,.34,.92],[.23,.58,.8]],
  [[.42,.34,.86],[.28,.6,.96],[.68,.49,.94],[.54,.66,.86]],
];

export function harvestArt(type: string, seed: number, quantity: number) {
  const count = Math.max(0, Math.min(4, quantity));
  return {
    anchors: (type === 'berry_bush' ? berries : clusters)[seed % 3].slice(0, count),
    nuts: type === 'palm_tree' ? count : 0,
    fronds: type === 'palm_tree' ? Math.min(3, Math.ceil(quantity / 2)) : 0,
  };
}

// Composite at high resolution once per appearance, never once per instance.
// The same origin applies to all harvest states, including the empty crown.
export function floraTexture(scene: Phaser.Scene, type: string, seed: number, quantity: number, max: number) {
  const spec = art[type];
  if (!spec || !scene.textures.exists('flora-' + spec.source[0])) return null;
  const isPalm = type === 'palm_tree';
  const variant = isPalm ? seed % 4 : spec.mineral ? seed%4 : spec.tree || spec.fruit ? seed % 3 : 0;
  const state = spec.fruit ? Math.min(quantity, isPalm ? 5 : 4)
    : spec.mineral ? Math.ceil(3 * quantity / Math.max(1, max))
    : type === 'vine_tree' || type === 'fern' ? Number(quantity > 0) : 0;
  const key = `island-flora:${type}:${variant}:${state}`;
  const { w, h } = spec;
  const source = isPalm && variant % 2 === 0 ? leaning
    : (type === 'wood' || type === 'large_tree') && variant === 2 ? mango : spec.source;
  const mirrored = spec.mineral ? variant%2===1 : isPalm ? variant >= 2 : type === 'wood' && variant === 1;
  const root = mirrored ? 1 - (source[5] ?? 0.5) : source[5] ?? 0.5;
  const resolution = h > 135 ? 2 : 3;
  const width = Math.ceil(w + h * 0.45) + 6, height = h + 12;
  const x = 3 + root * w, y = h + 3;
  if (!scene.textures.exists(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = width * resolution;
    canvas.height = height * resolution;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(resolution, resolution);
    ctx.imageSmoothingQuality = 'high';
    const draw = ([sheet, sx, sy, sw, sh]: Crop, dx: number, dy: number, dw: number, dh: number) => {
      if (!scene.textures.exists('flora-' + sheet)) return;
      const image = scene.textures.get('flora-' + sheet).getSourceImage() as HTMLImageElement;
      ctx.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
    };
    const body = (scale: number) => {
      ctx.save();
      if (mirrored) ctx.scale(-1, 1);
      draw(source, -(source[5] ?? 0.5) * w * scale, -h * scale, w * scale, h * scale);
      ctx.restore();
    };
    // Project the exact foliage silhouette onto the soil, plus contact shading.
    const shrink = spec.mineral ? 0.47 + state * 0.53 / 3 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(1, 0, -0.44, 0.31, 0, 0);
    body(shrink);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = 'rgba(27,30,16,.38)';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.translate(x, y - 1);
    ctx.scale(w * (spec.tree ? 0.27 : 0.54), Math.min(9, h * 0.2));
    const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    contact.addColorStop(0, 'rgba(25,18,8,.63)');
    contact.addColorStop(1, 'rgba(25,18,8,0)');
    ctx.fillStyle = contact;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    if(spec.mineral && variant>=2){
      ctx.filter='saturate(.6) brightness(.83)';
      ctx.scale(.95,.83);
    }
    body(shrink);
    ctx.restore();
    if (spec.tree && source !== palm && source !== leaning && source !== bamboo) {
      const size = Math.min(w * 0.45, 54);
      draw(variant === 2 ? item(8) : flowers, x - size * (variant === 1 ? 0.17 : 0.87), y - size * 0.68, size, size * 0.75);
    }
    if (spec.fruit && state) {
      const harvest = harvestArt(type, seed, state);
      if (isPalm) {
        const crown = source === leaning ? .55 : .485;
        const cx = 3 + w * (mirrored ? 1 - crown : crown);
        const cy = 3 + h * (source === leaning ? .345 : .317);
        ctx.save();
        ctx.translate(cx,cy);
        if (mirrored) ctx.scale(-1,1);
        for (const [angle,length] of [[-.94,38],[-.27,46],[-1.39,42]].slice(0,harvest.fronds)) {
          ctx.save();
          ctx.rotate(angle);
          draw(item(4),-length*.86,-length*.12,length,length);
          ctx.restore();
        }
        for (const [dx,dy,size] of [[-5,3,9],[3,1,8],[.5,7,9],[7,6,7]].slice(0,harvest.nuts)) {
          draw(item(0), dx-size/2, dy-size/2, size, size*1.1);
        }
        ctx.restore();
      } else {
        const berry = type === 'berry_bush';
        for (const [u,v,scale] of harvest.anchors) {
          ctx.save();
          ctx.translate(3+w*u,3+h*v);
          ctx.rotate((u-.5)*1.6);
          ctx.scale(scale,scale);
          const fruit = (dx:number,dy:number,r:number) => {
            ctx.save();
            ctx.translate(dx,dy);
            ctx.scale(r,r*(berry ? 1.05 : 1.32));
            ctx.fillStyle = 'rgba(24,16,5,.55)';
            ctx.beginPath(); ctx.arc(.25,.26,1.06,0,Math.PI*2); ctx.fill();
            const shade = ctx.createRadialGradient(-.36,-.45,0,0,0,1.04);
            shade.addColorStop(0, berry ? '#ffb68c' : '#ffe584');
            shade.addColorStop(.38,spec.fruit!);
            shade.addColorStop(.79, berry ? '#ad1433' : '#d45616');
            shade.addColorStop(1, '#59200d');
            ctx.fillStyle = shade;
            ctx.beginPath(); ctx.arc(0,0,1,0,Math.PI*2); ctx.fill();
            ctx.restore();
          };
          if (berry) {
            fruit(-1.3,-.6,1.46);
            fruit(1.35,-1,1.31);
            fruit(.5,1.4,1.58);
          } else {
            ctx.strokeStyle='#59421d';
            ctx.lineWidth=.85;
            ctx.beginPath(); ctx.moveTo(-1,-6); ctx.lineTo(0,-3); ctx.stroke();
            fruit(0,0,3.35);
            ctx.fillStyle='#779125';
            ctx.beginPath(); ctx.ellipse(-1.95,-4.5,2.55,.93,-.42,0,2*Math.PI); ctx.fill();
          }
          ctx.restore();
        }
      }
    }
    if (type === 'fern' && state) {
      for (const [dx, dy] of [[-9,11],[1,17],[8,8]]) {
        ctx.fillStyle = '#ceefff';
        ctx.beginPath(); ctx.arc(x + dx, y - dy, 1.5, 0, 2 * Math.PI); ctx.fill();
      }
    }
    if (type === 'vine_tree' && state) {
      ctx.lineWidth = 2;
      for (const dx of [-47,-34,29,44]) {
        ctx.strokeStyle = '#789537';
        ctx.beginPath(); ctx.moveTo(x + dx, y - 83);
        ctx.bezierCurveTo(x + dx - 10, y - 64, x + dx + 9, y - 40, x + dx, y - 25);
        ctx.stroke();
      }
    }
    if (!scene.textures.addCanvas(key, canvas)) return null;
  }
  return { key, originX: x / width, originY: y / height, scale: (0.88 + 0.015 * (seed % 17)) / resolution };
}
