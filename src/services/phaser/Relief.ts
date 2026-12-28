import type { Tile } from '../../types/world';
import { WORLD_CONFIG } from '../../data/worldConfig';

const size=WORLD_CONFIG.tileSize;
const step=size/4;
export const rise=42;
const clamp=(t:number)=>Math.max(0,Math.min(1,t));
const ease=(t:number)=>t*t*(3-2*t);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const level=(t?:Tile)=>Math.max(0,(t?.elevation??1)-1);

// Orthographic projection. Logic stays in ground coordinates. Every surface,
// foot point and pointer uses the same continuous height field.
export class Relief {
  private stride:number;
  private height:Float32Array;
  private paths:Float32Array;
  constructor(tiles:Tile[][]){
    const w=this.stride=tiles[0].length*4+1,h=tiles.length*4+1;
    this.height=new Float32Array(w*h);
    this.paths=new Float32Array(w*h);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const x=Math.floor((i-2)/4),y=Math.floor((j-2)/4);
      const a=tiles[y]?.[x],b=tiles[y]?.[x+1],c=tiles[y+1]?.[x],d=tiles[y+1]?.[x+1];
      const u=i/4-x-.5,v=j/4-y-.5;
      const path=(p?:Tile,q?:Tile)=>!!(p?.walkable && q?.walkable && (p.isRamp||q.isRamp) && level(p)!==level(q));
      const ramp=Math.max(path(a,b)?1-v:0,path(c,d)?v:0,path(a,c)?1-u:0,path(b,d)?u:0);
      const k=j*w+i;
      // Extend the tread beyond both lips so it blends into the approach.
      const head=(t?:Tile)=>t?.isRamp ? 1:0;
      this.paths[k]=Math.max(ramp,mix(mix(head(a),head(b),u),mix(head(c),head(d),u),v)*.9);
      // Break up straight ledges without shifting route centres.
      const bend=.09*Math.sin(i*.48+j*.39)+.046*Math.sin(i*.79-j*.92);
      const f=mix(ease(clamp((u-.5+bend)*1.8+.5)),u,ramp);
      const g=mix(ease(clamp((v-.5+bend)*1.8+.5)),v,ramp);
      const z=rise*mix(mix(level(a),level(b),f),mix(level(c),level(d),f),g);
      // A reverse slope must never fold over the walkable surface behind it.
      this.height[k]=j?Math.min(z,this.height[k-w]+step*.64):0;
    }
    // Carry each incline to the lower landing, even at an inside corner.
    for(const row of tiles)for(const t of row){
      if(!t.isRamp)continue;
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const q=tiles[t.y+dy]?.[t.x+dx];
        if(!q?.walkable || q.elevation===t.elevation)continue;
        for(let a=-3;a<=7;a++)for(let b=-3;b<=3;b++){
          const ix=4*t.x+2+a*dx-b*dy,iy=4*t.y+2+a*dy+b*dx;
          if(ix<0 || iy<0 || ix>=w || iy>=h)continue;
          const i=iy*w+ix;
          const fade=clamp(1-Math.max(-a,a-4,0)/3.2);
          this.paths[i]=Math.max(this.paths[i],fade*clamp(1-Math.abs(b)/3.6));
        }
      }
    }
    // Round staircase corners while preserving the ordered Y projection.
    const raw=this.height.slice();
    for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
      const k=j*w+i;
      this.height[k]=.56*raw[k]+.22*(raw[k-1]+raw[k+1]);
    }
  }
  private read(field:Float32Array,x:number,y:number){
    const w=this.stride;
    x=Math.max(0,Math.min(w-1.001,x/step));
    y=Math.max(0,Math.min(field.length/w-1.001,y/step));
    const i=Math.floor(x),j=Math.floor(y),k=j*w+i;
    return mix(mix(field[k],field[k+1],x-i),mix(field[k+w],field[k+w+1],x-i),y-j);
  }
  lift(x:number,y:number){return this.read(this.height,x,y)}
  tile(x:number,y:number){return this.lift((x+.5)*size,(y+.5)*size)}
  project(x:number,y:number){return y-this.lift(x,y)}
  ground(x:number,screenY:number){
    if(!this.lift(x,screenY))return screenY;
    let lo=screenY,hi=lo+3*rise;
    for(let i=0;i<16;i++){
      const mid=(lo+hi)/2;
      if(this.project(x,mid)<screenY)lo=mid;else hi=mid;
    }
    return (lo+hi)/2;
  }
  // Rasterise the inverse projection on an aligned mesh. Adjacent patches
  // share exactly the same boundary samples, including the texture gutter.
  mesh(x0:number,y0:number,length:number){
    const n=length/4+3;
    const points=new Float32Array(n*n*5);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=x0+(i-1)*4,sy=y0+(j-1)*4,y=this.ground(x,sy);
      const k=(j*n+i)*5;
      points[k]=y-sy;
      points[k+1]=(this.lift(x+6,y)-this.lift(x-6,y))/12;
      points[k+2]=(this.lift(x,y+6)-this.lift(x,y-6))/12;
      points[k+3]=this.read(this.paths,x,y);
      const z=y-sy;
      points[k+4]=clamp((this.lift(x-7,y-14)-z)/24)*.46+clamp((this.lift(x-14,y-26)-z)/36)*.24;
    }
    return {points,n};
  }
}
