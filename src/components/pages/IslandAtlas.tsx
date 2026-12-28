import { useEffect, useRef } from 'react';
import { WorldGenerator } from '../../services/phaser/WorldGenerator';
import { smoothField } from '../../services/phaser/IslandTerrain';
import { artHash } from '../../services/phaser/TerrainArt';
import './IslandAtlas.css';

const stops=[
  ['bucht','Schiffbruchbucht',124,194],['fall','Wasserfall',96,82],
  ['pass','Bergpass',53,101],['lagune','Lagune',194,100],
  ['furt','Furt',90,96],['klippe','Nordklippen',108,17],
] as const;
const width=1250,height=850;
const colors:Record<string,number[]>={
  beach:[231,203,149],grass:[148,157,72],tall_grass:[124,141,52],forest:[57,99,44],
  sparse_forest:[83,120,51],dense_jungle:[36,79,44],hills:[127,133,75],mountain:[133,122,98],
  impassable:[109,98,86],rock:[109,105,87],river:[46,144,146],falls:[213,247,237],ford:[115,172,165],
  reef:[181,209,181],lagoon:[51,179,174],
};

// Render a shaded chart of the playable seed, without creating a save slot.
function draw(canvas:HTMLCanvasElement){
  const c=canvas.getContext('2d')!;
  const world=new WorldGenerator().generate(2026);
  const {tileMap:tiles,width:w,height:h}=world;
  const flat=tiles.flat();
  const level=Float32Array.from(flat,t=>t.elevation);
  const relief=smoothField(level,w,h,2);
  const shelf=smoothField(Float32Array.from(level,n=>n?1:0),w,h,9);
  const image=c.createImageData(width,height);
  const scale=width/w;
  for(let py=0;py<height;py++)for(let px=0;px<width;px++){
    const n=(artHash(px,py)%1000)/1000-.5;
    const x=(px+1.5*Math.sin(py*.35)+n*2)/scale;
    const y=(py+1.2*Math.sin(px*.45)+n*2)*h/height;
    const tx=Math.max(0,Math.min(w-1,Math.floor(x))),ty=Math.max(0,Math.min(h-1,Math.floor(y)));
    const i=ty*w+tx,t=flat[i],j=(py*width+px)*4;
    const glint=Math.sin(py*.9+px*.12+Math.sin(px/6))*5+Math.cos(py*2-px*.19)*4;
    const deep=Math.min(1,shelf[i]*2.8);
    const ocean=[9+32*deep+glint,49+124*deep+glint,76+101*deep+glint];
    const rgb=colors[t.landscape??t.type]??ocean;
    const slope=level[i]?((relief[i+1]-relief[i-1])*.64+(relief[i+w]-relief[i-w])*.4):0;
    const surf=!level[i] && !t.landscape && (level[i-1]||level[i+1]||level[i+w]||level[i-w]);
    const light=1+slope+n*(t.elevation>=3?.46:.23)+.043*Math.sin(x*.27+Math.sin(y*.19)*3)*Math.cos(y*.25+x*.06);
    for(let k=0;k<3;k++)image.data[j+k]=rgb[k]*light+(surf?70+80*n:0);
    image.data[j+3]=255;
  }
  c.putImageData(image,0,0);
  for(const r of world.resources){
    if(!['wood','bamboo','large_tree','banyan_tree','palm_tree','exotic_fruit','rubber_tree','cacao_tree','breadfruit_tree'].includes(r.type))continue;
    const x=(r.x+.5)*scale,y=(r.y+.5)*height/h;
    const a=artHash(r.x,r.y);
    const radius=(r.type==='large_tree'?9:4)+(a%35)/10;
    c.fillStyle='#06161066';c.beginPath();c.arc(x+radius*.53,y+radius*.56,radius,0,Math.PI*2);c.fill();
    const crown=c.createRadialGradient(x-radius*.4,y-radius*.5,0,x,y,radius);
    crown.addColorStop(0,a%3?'#8baf40':'#b0b746');crown.addColorStop(.52,a%2?'#466e20':'#325d23');crown.addColorStop(1,'#153e23');
    c.fillStyle=crown;c.beginPath();c.arc(x,y,radius,0,Math.PI*2);c.fill();
  }
}

export default function IslandAtlas(){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const id=requestAnimationFrame(()=>{if(ref.current)draw(ref.current)});
    return ()=>cancelAnimationFrame(id);
  },[]);
  return <main className="island-atlas">
    <h1>Inselreise</h1>
    <p>Wähle einen Startpunkt für einen eigenen Spielstand.</p>
    <div>
      <canvas ref={ref} width={width} height={height} aria-label="Gelände der Insel 2026"/>
      {stops.map(([key,label,x,y])=><a key={key} href={'?insel='+key} style={{left:(key==='furt' ? x*.4-8 : key==='fall'?x*.4+7:x*.4)+'%',top:y*.4+'%'}}>{label}</a>)}
    </div>
    <a href="./">Zum Hauptmenü</a>
  </main>;
}
