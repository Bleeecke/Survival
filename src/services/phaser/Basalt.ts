import { artHash } from './TerrainArt';

// Bake variations once, rather than constructing columns in the hot patch loop.
// Each column has a tilted cap and a fractured, vertically striated face. Both
// surfaces use the same local rock as the boulders around the pass.
const cliffs = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
const width = 224, height = 184;
const variants = 8;

function bake(source: HTMLImageElement) {
  const sheets = document.createElement('canvas');
  sheets.width = variants * width;
  sheets.height = height;
  const g = sheets.getContext('2d')!;
  for (let i=0; i<variants; i++) {
    g.save();
    g.translate(i*width,0);
    let sample=0;
    const random = (n:number) => artHash(i,sample++,977)%n;
    for (let x=16; x<width-30;) {
      const w = 17 + random(34);
      const h = 14 + random(34);
      const crown = h+14+random(15);
      const base = 145 + random(31);
      const lean = random(22)-10;
      const fall = random(14)-6;
      const split = x+random(Math.floor(w/2))+5;
      const edge = x+w;
      g.save();
      g.beginPath();
      g.moveTo(x-3,crown);
      g.lineTo(x+3,h);
      g.lineTo(split,h-5);
      g.lineTo(edge,h+fall);
      g.lineTo(edge+4,crown+fall);
      g.lineTo(edge+lean,base-25);
      g.lineTo(edge+lean+4,base-13);
      g.lineTo(split+lean,base);
      g.lineTo(x+lean-6,base-5);
      g.lineTo(x+lean-3,base-37);
      g.lineTo(x-4,crown+29);
      g.closePath();
      g.clip();
      const sx=980+random(78), sy=282+random(36);
      g.fillStyle='#50463d';
      g.fillRect(0,0,width,height);
      g.drawImage(source,sx,sy,45+random(25),75+random(17),x-17,h-5,w+35,180);
      const light=g.createLinearGradient(x,crown,edge,crown-lean*.32);
      light.addColorStop(0,'#f9ca8455');
      light.addColorStop(.12,'#b4844912');
      const facet=.21+random(45)*.01;
      light.addColorStop(facet,'#27253459');
      light.addColorStop(facet+.02,'#191a258d');
      light.addColorStop(.9,'#171624bf');
      light.addColorStop(1,'#0b0703c4');
      g.fillStyle=light;
      g.fillRect(0,0,width,height);
      g.beginPath();
      g.moveTo(x-5,crown);
      g.lineTo(split,crown+4);
      g.lineTo(edge+5,crown+fall);
      g.lineTo(edge+5,0);
      g.lineTo(x-5,0);
      g.clip();
      g.drawImage(source,128+random(180),271,58,33,x-5,h-5,w+10,crown-h+17);
      g.restore();
      x+=w-4;
    }
    // Occlusion in the lower crevices without a solid, straight baseline.
    g.globalCompositeOperation='source-atop';
    const shadow=g.createLinearGradient(0,35,0,175);
    shadow.addColorStop(0,'#48443b00');
    shadow.addColorStop(.8,'#11101d49');
    shadow.addColorStop(1,'#15141ad4');
    g.fillStyle=shadow;
    g.fillRect(0,0,width,height);
    g.restore();
  }
  cliffs.set(source,sheets);
  return sheets;
}

export function paintBasalt(ctx:CanvasRenderingContext2D,source:HTMLImageElement,seed:number,
  length:number,depth:number) {
  const sheets=cliffs.get(source) ?? bake(source);
  ctx.drawImage(sheets,(seed%variants)*width,0,width,height,-length*.5,-depth*.5,length,depth);
}
