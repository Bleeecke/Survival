import { paintShore, stream } from './IslandShore';
import { Relief, rise } from './Relief';
import type Phaser from 'phaser';
import type { Tile } from '../../types/world';
import { artHash } from './TerrainArt';

const ATLAS = 'island-ground';
const SIDE = 4; // cells per cached patch
export function preloadTerrain(scene: Phaser.Scene) {
  scene.load.image('basalt-face','./island/terrain/basalt.png');
  scene.load.image('island-ridges', './island/terrain/ridge.webp');
  scene.load.image(ATLAS, './island/terrain/ground.webp');
}

type Crest = { x: number; y: number; nx: number; ny: number };
type Patch = { texture: Phaser.Textures.CanvasTexture; image: Phaser.GameObjects.Image; foam: Crest[] };
interface Ground {
  relief: number;
  water: number;
  sand: number;
  jungle: number;
  stone: number;
  depth: number;
  fresh: number;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// Join opposite edges in a narrow overlap, avoiding mirrored rock formations.
const BLEED = 64;
function wrapAtlas(atlas: ImageData) {
  const src = atlas.data, side = atlas.width >> 1;
  for (const step of [4, atlas.width * 4]) {
    for (let t = 0; t < atlas.width; t++) {
      for (let i = 0; i < BLEED; i++) {
        const weight = i / BLEED;
        const index = (i + 3) * step + t * (step === 4 ? atlas.width * 4 : 4);
        for (const offset of [index, index + side * step]) {
          for (let c = 0; c < 3; c++) {
            src[offset+c] = mix(src[offset+c+(side - 6 - BLEED)*step], src[offset+c], weight);
          }
        }
      }
    }
  }
}

// Feather coast corners using the eight surrounding cells. A single isolated
// island or pool keeps the majority vote at its own centre.
function ground(tiles: Tile[][], x: number, y: number): Ground {
  const type = tiles[y]?.[x]?.type ?? 'water';
  let water = type === 'water' || tiles[y]?.[x]?.landscape === 'ford' ? 0.58 : 0;
  let depth = 1;
  let relief = 0;
  const tile = tiles[y]?.[x];
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const neighbor = tiles[y + dy]?.[x + dx]?.type ?? 'water';
    // Shade the lower slope and catch light on the upper rim. Bilinear
    // interpolation below keeps this continuous across patch boundaries.
    const other = tiles[y+dy]?.[x+dx];
    if (tile && other && type !== 'water' && neighbor !== 'water' && Math.abs(dx)+Math.abs(dy)===1) {
      const diff = tile.elevation-other.elevation;
      const weight = tile.isRamp || other.isRamp ? .5 : 1;
      relief += weight * (diff > 0 ? .12 : diff < 0 ? -.21 : 0);
    }
    if (neighbor !== 'water' && other?.landscape !== 'ford') depth = Math.min(depth, Math.sqrt(dx * dx + dy * dy) / 5);
    else if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && (dx || dy)) water += dx && dy ? 0.025 : 0.08;
  }
  const fresh = stream(tile);
  const rocky = tile?.landscape === 'rock';
  if (tile?.landscape === 'lagoon') depth = depth*.28 + .05*Math.sin(x*.48+y*.21);
  if (tile?.landscape === 'reef') depth *= .46;
  if (fresh) depth = tile?.landscape === 'ford' ? .08 : .47;
  return {
    water, depth, fresh: +fresh, relief:Math.max(-.25,Math.min(.16,relief)),
    sand: +(!fresh && !rocky) * +(type === 'beach' || type === 'sand' || type === 'water'),
    jungle: type === 'sparse_forest' ? 0.45 : type === 'forest' || type === 'dense_jungle' ? 1 : type === 'tall_grass' ? 0.2 : 0,
    stone: rocky ? .94 : type === 'hills' ? 0.46 : +(type === 'rock' || type === 'impassable' || type === 'mountain'),
  };
}

// CPU-composite only newly exposed patches. All samples (including the overlap
// used for linear filtering) are in world coordinates, independent of camera.
function paint(patch: Patch, tiles: Tile[][], tx: number, ty: number, size: number,
               scale: number, atlas: ImageData, ridges: HTMLImageElement, terrain:Relief, basalt:ImageData) {
  const {points,n:cols}=terrain.mesh(tx*size,ty*size,SIDE*size);
  const { texture, foam } = patch;
  foam.length = 0;
  const stride = size * scale;
  const width = stride * SIDE + 2;
  const pixels = texture.context.createImageData(width, width);
  const out = pixels.data, src = atlas.data, half = atlas.width >> 1;
  const row = atlas.width * 4, ocean = row * half;
  const period = half - 6 - BLEED;
  const offsets = new Float32Array(width * 7);
  for (let i = 0; i < width; i++) {
    const x = tx * size + (i - 1) / scale;
    offsets[i*7] = 9 * Math.sin(x / 18);
    offsets[i*7+1] = Math.sin(x / 8);
    offsets[i*7+2] = Math.cos(x / 8);
    offsets[i*7+3] = Math.cos(x / 4);
    offsets[i*7+4] = Math.sin(x / 4);
    offsets[i*7+5] = Math.sin(x / 27);
    offsets[i*7+6] = Math.cos(x / 27);
  }
  const samples = Array.from({ length: SIDE + 2 + Math.ceil(3*rise/size) }, (_, y) =>
    Array.from({ length: SIDE + 2 }, (_, x) => ground(tiles, tx + x - 1, ty + y - 1)));
  for (let j = 0; j < width; j++) {
    const py = ty * stride + j - 1;
    const y = py / scale;
    const meshY=(j-1)/(4*scale)+1;
    const my=Math.floor(meshY),fy=meshY-my;
    const shift = 7 * Math.sin(y / 21) + 10 * Math.cos(y / 47);
    const sin12 = Math.sin(y/12), cos12 = Math.cos(y/12);
    const sin5 = Math.sin(y/5), cos5 = Math.cos(y/5);
    const sin49 = Math.sin(y/49), cos49 = Math.cos(y/49);
    for (let i = 0; i < width; i++) {
      const px = tx * stride + i - 1;
      const x = px / scale;
      const meshX=(i-1)/(4*scale)+1;
      const mx=Math.floor(meshX),fx=meshX-mx;
      const top=(my*cols+mx)*5,bottom=top+cols*5;
      const sample=(k:number)=>mix(mix(points[top+k],points[top+k+5],fx),
        mix(points[bottom+k],points[bottom+k+5],fx),fy);
      const lift=sample(0);
      const vy=(j-1+lift*scale)/stride+.5;
      const iy=Math.floor(vy),v=vy-iy;
      const ux = (i - 1) / stride + 0.5;
      const ix = Math.floor(ux), u = ux - ix;
      const a = samples[iy][ix], b = samples[iy][ix + 1], c = samples[iy + 1][ix], d = samples[iy + 1][ix + 1];
      const water = mix(mix(a.water, b.water, u), mix(c.water, d.water, u), v);
      const n = (artHash(px, py) & 255) / 255;
      const base = i*7;
      const ripple = 0.019 * (offsets[base+1] * cos12 + offsets[base+2] * sin12)
        + 0.011 * (offsets[base+3] * cos5 + offsets[base+4] * sin5);
      const fresh = mix(mix(a.fresh,b.fresh,u),mix(c.fresh,d.fresh,u),v);
      const tide = water + ripple + fresh*(sin49*.08+cos12*.038+offsets[base+1]*.03) - 0.5;
      const k = (j * width + i) * 4;
      const s = 4 * (Math.floor(2.65 * x + shift + 64) % period + 3)
        + row * (Math.floor(3.05 * (y+lift) + offsets[base] + 64) % period + 3);
      if (tide > -0.17) {
        const deep = clamp((mix(mix(a.depth,b.depth,u),mix(c.depth,d.depth,u),v) - 0.25) * 1.17);
        const wet = clamp(1 + tide * 6) * 0.18;
        const amount = clamp(tide * 4.5 + 0.27);
        const surf = clamp(1 - Math.abs(tide + (n - 0.5) * 0.035) * 32) * 0.94
          + clamp(1 - Math.abs(tide - 0.041) * 9) * (n ** 4) * 0.72;
        const sea = s + ocean;
        const dry = s + 4 * half;
        const shade = 1 - deep * 0.72;
        out[k]   = mix(mix(src[dry] * (1 - wet), src[sea] * shade + deep * 4, amount), 255, clamp(surf));
        out[k+1] = mix(mix(src[dry+1] * (1 - wet), src[sea+1] * shade + deep * 42, amount), 255, clamp(surf));
        out[k+2] = mix(mix(src[dry+2] * (1 - wet), src[sea+2] * shade + deep * 72, amount), 248, clamp(surf));
        if (fresh > 0) {
          const shadow = clamp(fresh*2.7);
          const light = clamp(.54+tide*1.63);
          out[k] = mix(out[k],src[sea]*.44*light,shadow);
          out[k+1] = mix(out[k+1],(src[sea+1]*.6+17)*light,shadow);
          out[k+2] = mix(out[k+2],(src[sea+2]*.59+18)*light,shadow);
        }
        if (fresh < .15 && Math.abs(tide) < 0.021 && i > 0 && j > 0 && i < width-1 && j < width-1 && px % scale === 0 && py % scale === 0) {
          const nx = mix(a.water - b.water, c.water - d.water, v);
          const ny = mix(a.water - c.water, b.water - d.water, u);
          foam.push({ x, y, nx, ny });
        }
      } else {
        const sand = mix(mix(a.sand,b.sand,u),mix(c.sand,d.sand,u),v);
        const jungle = mix(mix(a.jungle,b.jungle,u),mix(c.jungle,d.jungle,u),v);
        const scree = mix(mix(a.stone,b.stone,u),mix(c.stone,d.stone,u),v);
        const stone = scree * clamp(.82 + .19 * sin49 + .19 * offsets[base+5] + ripple*4);
        const rough = ripple * 2 + (n - 0.5) * 0.1 + (src[s+1] - 140) / 700;
        const shore = clamp((sand - 0.33 - rough) * 3);
        const woods = clamp(jungle + rough * 0.4);
        const light = mix(mix(a.relief,b.relief,u),mix(c.relief,d.relief,u),v);
        const slope = 0.97 + light + 0.08 * (offsets[base+5] * cos49 + offsets[base+6] * sin49);
        const dry = s + 4 * half;
        const leaves = dry + ocean;
        const grain = (src[dry+1]-185)*.63+(src[s+1]-110)*.28;
        const rock = 131 + grain + ripple*385 + (n-.5)*18;
        out[k]   = mix(mix(mix(src[s] * 0.91, src[leaves] * 0.74, woods), rock, stone), src[dry], shore) * slope;
        out[k+1] = mix(mix(mix(src[s+1] * 1.05, src[leaves+1] * 0.94, woods), rock * 0.96, stone), src[dry+1], shore) * slope;
        out[k+2] = mix(mix(mix(src[s+2] + 26, src[leaves+2] + 12, woods), rock * 0.86, stone), src[dry+2], shore) * slope;
      }
      // Shade one continuous face per sample. No overlapping cliff sprites.
      const dx=sample(1), dy=sample(2), path=sample(3);
      const shadow=sample(4);
      if(tide<-.13 && (dx || dy || shadow || path)){
        const grit=ripple*2+(n-.5)*.09;
        const trail=clamp((path-.2+grit)*2.65);
        const steep=Math.sqrt(dx*dx+dy*dy);
        const face=clamp((steep-.38+grit)*1.75)*(1-trail);
        const stoneX=Math.floor(3.1*x+11*sin49+34)%basalt.width;
        const stoneY=Math.floor(3.1*y+14*offsets[base+5]+41)%basalt.height;
        const bIndex=(stoneY*basalt.width+stoneX)*4;
        const normal=(dx*.56+dy*.31)/Math.sqrt(1+steep*steep);
        const foot=1-shadow*(1-.48*face-.68*trail);
        const sun=1.26+normal;
        const moss=clamp((src[s+1]-86)*.016+grit)*clamp((1.6-steep)*.64)*(1-trail);
        const gravel=basalt.data[bIndex+1]-85;
        const earth=src[s+4*half+1]*.68+grit*116+gravel*.34;
        const edge=clamp((-.13-tide)*6);
        for(let q=0;q<3;q++){
          const soil=mix(out[k+q],earth*(q===0?1.12:q===1?.83:.55),trail*.86);
          const cliff=mix(basalt.data[bIndex+q]*sun+10,src[s+q]*.78,moss*.66);
          const shade=mix(soil*(1+normal*.24),cliff,face);
          out[k+q]=mix(out[k+q],shade*foot,edge);
        }
      }
      out[k+3] = 255;
    }
  }
  texture.context.putImageData(pixels, 0, 0);

  // Project loose gravel along ramp shoulders using the terrain coordinates.
  const ctx=texture.context;
  ctx.save();
  ctx.setTransform(scale,0,0,scale,1-tx*stride,1-ty*stride);
  for(let j=ty-1;j<=ty+SIDE+4;j++)for(let i=tx-1;i<=tx+SIDE;i++){
    const tile=tiles[j]?.[i];
    if(!tile?.isRamp)continue;
    for(let k=0;k<34;k++){
      const seed=artHash(i,j,k+78);
      const x=(i+.5)*size+(seed%49-24),y=(j+.5)*size+((seed>>>9)%53-26);
      const py=terrain.project(x,y);
      const r=.32+((seed>>>17)%15)*.084;
      ctx.fillStyle='#27190678';
      ctx.beginPath();ctx.ellipse(x+.3,py+.5,r*1.35,r*.78,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=seed%2?'#b8a47a':'#91866e';
      ctx.beginPath();ctx.ellipse(x,py,r,r*.67,0,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.restore();
  paintShore(texture.context,ridges,tiles,tx,ty,SIDE,size,scale);
  texture.refresh();
}

export class IslandSurface {
  private patches = new Map<string, Patch>();
  private atlas?: ImageData;
  private basalt!: ImageData;
  relief!: Relief;
  private scale = 1;
  private serial = 0;
  render(scene: Phaser.Scene, tiles: Tile[][], size: number, x0: number, y0: number, x1: number, y1: number) {
    if (!scene.textures.exists('island-ridges') || !scene.textures.exists(ATLAS) || !scene.cameras.main.worldView.width) return false;
    if (!this.atlas) {
      const source = scene.textures.get(ATLAS).getSourceImage() as HTMLImageElement;
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      const context = canvas.getContext('2d');
      if (!context) return false;
      context.drawImage(source, 0, 0);
      this.atlas = context.getImageData(0, 0, canvas.width, canvas.height);
      wrapAtlas(this.atlas);
      canvas.width=canvas.height=1024;
      context.drawImage(scene.textures.get('basalt-face').getSourceImage() as HTMLImageElement,0,0,1024,1024);
      this.basalt=context.getImageData(0,0,1024,1024);
    }
    // Keep the pixel budget bounded when zoomed all the way out.
    const camera = scene.cameras.main;
    const scale = camera.zoom < 1.6 ? 1 : camera.zoom < 3.5 ? 2 : 3;
    if (this.scale !== scale) {
      for (const { texture, image } of this.patches.values()) {
        image.destroy();
        scene.textures.remove(texture.key);
      }
      this.patches.clear();
      this.scale = scale;
    }
    const spare: Patch[] = [];
    for (const [id, patch] of this.patches) {
      const [x,y] = id.split(',').map(Number);
      if (x + SIDE <= x0 || y + SIDE <= y0 || x > x1 || y > y1) {
        spare.push(patch);
        this.patches.delete(id);
      }
    }
    const width = SIDE * size * this.scale + 2;
    for (let y = y0 - y0 % SIDE; y <= y1; y += SIDE) {
      for (let x = x0 - x0 % SIDE; x <= x1; x += SIDE) {
        const id = x + ',' + y;
        if (this.patches.has(id)) continue;
        let patch = spare.pop();
        if (!patch) {
          const key = 'surface-' + this.serial++;
          const texture = scene.textures.createCanvas(key, width, width)!;
          const image = scene.add.image(0, 0, key).setDepth(-1).setOrigin(0).setScale(1 / this.scale);
          patch = { texture, image, foam: [] };
        }
        patch.image.setPosition(x * size - 1 / this.scale, y * size - 1 / this.scale);
        paint(patch, tiles, x, y, size, this.scale, this.atlas, scene.textures.get('island-ridges').getSourceImage() as HTMLImageElement,this.relief,this.basalt);
        this.patches.set(id, patch);
      }
    }
    for (const { texture, image } of spare) {
      image.destroy();
      scene.textures.remove(texture.key);
    }
    return true;
  }

  drawFoam(g: Phaser.GameObjects.Graphics, phase: number) {
    if (!this.atlas) return false;
    for (const { foam } of this.patches.values()) {
      for (const { x, y, nx, ny } of foam) {
        const wave = Math.sin(phase + Math.sin((x + y) / 43) * 0.85);
        const depth = 6 * wave + Math.sin((x + y) / 6 + phase);
        g.fillStyle(0xeefffa, 0.29 + wave * 0.14);
        g.fillCircle(x + nx * depth, y + ny * depth, 0.5 + (artHash(x, y) % 8) * 0.08);
      }
    }
    return true;
  }
}
