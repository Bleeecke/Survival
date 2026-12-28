import type { Tile } from '../../types/world';
import type { IslandSettings } from '../../types/generation';
import { mainlandDistances, quantile, smoothField } from './IslandTerrain';

// Broad headlands, sheltered south cove and the hooked eastern reef. Distances
// are in percent of the map; noise and the sea level vary with seed and settings.
const outline=[
  [3,36],[11,14],[18,5],[34,9],[41,6],[59,10],[66,16],[56,25],
  [65,28],[78,17],[91,12],[97,22],[89,30],[80,29],[75,39],[81,45],
  [76,50],[82,56],[92,52],[96,60],[88,70],[78,72],[72,83],[64,91],
  [61,82],[53,77],[46,77],[39,81],[34,93],[25,88],[19,78],[7,72],
  [11,63],[4,56],[9,44],
];
function distance(x:number,y:number){
  let inside=false,best=Infinity;
  for(let i=0,j=outline.length-1;i<outline.length;j=i++){
    const [a,b]=outline[j], [c,d]=outline[i], dx=c-a,dy=d-b;
    if((b>y)!==(d>y) && x<a+(y-b)*dx/dy)inside=!inside;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
    best=Math.min(best,(x-a-t*dx)**2+(y-b-t*dy)**2);
  }
  return (inside?1:-1)*Math.sqrt(best);
}

type Noise=(x:number,y:number,seed:number,scale:number)=>number;
type Maker=(x:number,y:number,type:string,elevation:number)=>Tile;
export function sculptIsland(field:Float32Array,w:number,h:number,seed:number,s:IslandSettings,make:Maker,noise:Noise){
  const shore=new Float32Array(w*h), relief=new Float32Array(w*h);
  const phase=seed%31;
  const channel=Array.from({length:h},(_,y)=>Math.round(w*(.398+.029*Math.sin(y*.067+phase)+.009*Math.sin(y*.188))));
  const source=Math.round(h*.32);
  for(let i=0;i<shore.length;i++){
    const x=i%w,y=Math.floor(i/w), u=x/w,v=y/h;
    const warp=(k:number)=>noise(x+73*k,y+93*k,seed+k,33)-.5;
    shore[i]=distance(100*u+warp(1)*7,100*v+warp(2)*7)+s.coastRoughness*
      (8*(noise(x,y,seed,10)-.5)+3*(noise(x,y,seed+7,4)-.5));
    const spine=.165+.095*Math.sin(7*u+phase*.06)+warp(4)*.105;
    const ridge=Math.exp(-((v-spine)**2)/.022-((u-.27)**2)/.145);
    const spur=Math.exp(-((u-.165+v*.085)**2)/.009-((v-.38)**2)/.095);
    const valley=Math.exp(-(((x-channel[y])/13)**2))*Math.min(1,Math.max(0,(y-source)/14));
    relief[i]=ridge*.84+spur*.44+field[i]*.42+warp(5)*.24-valley*.31
      +s.terrainRoughness*(noise(x,y,seed+2,8)-.5)*.34;
  }
  const sea=quantile(Array.from(shore),1-s.landFraction);
  const land=Uint8Array.from(shore,(v,i)=>v>sea && i%w>2 && i%w<w-3 && i>=3*w && i<(h-3)*w?1:0);
  const ocean=mainlandDistances(land,w,h);
  const labels:Tile['landscape'][]=[];
  // Two shallow crossings connect the valley floor. Leave the opposite bank
  // intact at the mouth, even on very small, heavily eroded islands.
  let start=source;
  while(start<h*.52 && ocean[start*w+channel[start]]<7)start++;
  for(let y=start;y<h-2;y++){
    const fall=y<start+3;
    const center=fall?channel[start]:channel[y];
    if(!ocean[y*w+center])break;
    const ford=!fall && ((y-start)%37===15 || (y-start)%37===16);
    for(let x=center-1;x<=center+1;x++){
      const i=y*w+x;
      if(!ocean[i])continue;
      labels[i]=fall?'falls':ford?'ford':'river';
      if(!ford)land[i]=0;
    }
  }
  mainlandDistances(land,w,h);
  const height=smoothField(relief,w,h,Math.floor(s.plateauSize/2));
  const values=Array.from(height).filter((_,i)=>land[i] && ocean[i]>s.beachWidth);
  const plateau=quantile(values,1-s.plateauFraction-s.mountainFraction);
  const mountain=quantile(values,1-s.mountainFraction), peak=quantile(values,1-s.mountainFraction*.15);
  return Array.from({length:h},(_,y)=>Array.from({length:w},(_,x)=>{
    const i=y*w+x, u=x/w,v=y/h,alt=height[i];
    const humid=noise(x+500,y+1000,seed,s.moistureScale)+.32*Math.exp(-((u-.46)**2)/.034)-(u<.29?.24:0);
    const rock=noise(x+230,y+230,seed+1,s.rockScale);
    let kind=labels[i],type='water',level=0;
    if(!land[i]){
      if(!kind && u>.7 && v>.21 && v<.64){
        const edge=.915+.027*Math.sin(y*.124)+.03*rock+.018*Math.sin(y*.24);
        if(Math.abs(u-edge)<.008 && rock>.29 && Math.sin(y*.09)<.94)kind='reef';
        else if(u<edge)kind='lagoon';
      }
    }else{
      const sand=(v>.62 && u>.31 && u<.66) || (u>.69 && v>.22 && v<.65 && rock>.19) || (v>.48 && rock>.64);
      const width=s.beachWidth*(.72+rock*.64);
      level=alt<plateau?1:alt<mountain?2:alt<peak?3:4;
      if(kind==='ford'){level=1;type='grass';}
      else if(sand && ocean[i]<=Math.max(1,width)){type='beach';level=1;}
      else if(ocean[i]===1 || (!sand && ocean[i]<=2)){
        kind='rock';type='hills';level=ocean[i];
      }else if(level===4)type=rock>.54?'impassable':'mountain';
      else if(level===3)type=rock>.45?'mountain':humid>.75?'forest':'hills';
      else if(humid>.83)type='dense_jungle';
      else if(humid>.62)type='forest';
      else if(humid>.48)type='sparse_forest';
      else type=humid>.33?'tall_grass':'grass';
    }
    const tile=make(x,y,type,level);
    if(kind)tile.landscape=kind;
    return tile;
  }));
}

export function baySpawn(tiles:Tile[][]){
  const h=tiles.length,w=tiles[0].length;
  let best=Infinity,spot;
  for(let y=Math.floor(h*.55);y<h-3;y++)for(let x=3;x<w-3;x++){
    if(tiles[y][x].type!=='beach'||tiles[y+1][x].type!=='water'||tiles[y+1][x].landscape)continue;
    const score=Math.abs(x-w*.495)+Math.abs(y-h*.78)*.22+
      (tiles[y-2][x].type!=='beach'?4:0);
    if(score<best){best=score;spot={spawnX:x,spawnY:y};}
  }
  return spot;
}
