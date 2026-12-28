import type { DroppedItem, WorldResource } from '../../types/world';
import { RESOURCE_NAMES } from '../../data/discoveries';
import { WORLD_CONFIG } from '../../data/worldConfig';

const size = WORLD_CONFIG.tileSize;
const loose = new Set(['sticks','flint','pebbles','driftwood','shells','coconut','palm_leaf','herbs','mushroom','coconut_shell']);
export type Find = WorldResource | DroppedItem;
export const kind = (f:Find)=>'type' in f ? f.type : f.resourceId;
export const looseItem = (r: WorldResource)=>loose.has(r.type) && r.quantity>0;
const names:Record<string,string> = {sticks:'Äste',pebbles:'Bruchstein',herbs:'Kräuter',food:'Beeren',shells:'Muscheln',palm_leaf:'Palmenblatt'};
export const lootName = (id:string)=>names[id] ?? RESOURCE_NAMES[id] ?? id.replaceAll('_',' ');
export function lootColor(f:Find){
  const id=kind(f);
  if (/poison|spoiled|rotten/.test(id) || ('durability' in f && f.durability===0)) return '#ff8066';
  if (/obsidian|iron_axe|iron_pickaxe/.test(id)) return '#ffd252';
  if (/iron_|granite|improved_/.test(id)) return '#8ccaff';
  if (('quality' in f && f.quality==='good') || /herbs|remedy|bandage/.test(id)) return '#a9ee84';
  return '#fff2d6';
}

export class IslandLoot {
  private marks = new Map<string,HTMLButtonElement>();
  private all = false;
  private onAlt=(e:KeyboardEvent)=>{
    if(e.key==='Alt'){ e.preventDefault(); this.all=e.type==='keydown'; }
  };
  private reset=()=>{this.all=false};
  private layer=document.createElement('div');
  private choose:(find:Find)=>void;
  constructor(container: HTMLElement, choose:(find:Find)=>void){
    this.choose=choose;
    this.layer.className='loot-layer';
    container.appendChild(this.layer);
    window.addEventListener('keydown',this.onAlt);
    window.addEventListener('keyup',this.onAlt);
    window.addEventListener('blur',this.reset);
  }
  hide(hidden:boolean){this.layer.hidden=hidden}
  destroy(){
    this.layer.remove();
    window.removeEventListener('keydown',this.onAlt);
    window.removeEventListener('keyup',this.onAlt);
    window.removeEventListener('blur',this.reset);
  }
  update(cam:Phaser.Cameras.Scene2D.Camera, finds:Find[], px:number,py:number, sight:number, active:string){
    const live=new Set<string>();
    const boxes=[{x:cam.width/2,y:cam.height/2-14*cam.zoom,w:10*cam.zoom}];
    const view=cam.worldView;
    for (const f of finds){
      const dx=f.x-px,dy=f.y-py;
      const distance=Math.hypot(dx,dy);
      if(distance>sight || !f.quantity) continue;
      const x=Math.round(((f.x+.5)*size-view.x)*cam.zoom);
      const y=Math.round(((f.y+.66)*size-view.y)*cam.zoom);
      if(x<0 || y<0 || x>cam.width || y>cam.height)continue;
      live.add(f.id);
      let mark=this.marks.get(f.id);
      if(!mark){
        mark=document.createElement('button');
        mark.type='button';
        mark.appendChild(document.createElement('span'));
        const id=f.id;
        mark.onclick=()=>{const item=this.current.find(item=>item.id===id);if(item)this.choose(item)};
        this.layer.appendChild(mark);
        this.marks.set(f.id,mark);
      }
      const text=lootName(kind(f))+(f.quantity>1?' ×'+f.quantity:'');
      const tag=mark.firstElementChild as HTMLElement;
      if(tag.textContent!==text){
        tag.textContent=text;
        mark.setAttribute('aria-label',text+' aufheben');
        mark.style.color=lootColor(f);
      }
      const show=this.all || active===f.id || distance<=4.2 || mark.matches(':hover,:focus-visible');
      mark.classList.toggle('labelled',show);
      mark.classList.toggle('chosen',active===f.id);
      mark.style.transform='translate('+x+'px,'+y+'px)';
      if(!show) continue;
      const w=text.length*4.8+14;
      const cx=Math.max(w,Math.min(cam.width-w,x));
      let cy=y-14*cam.zoom;
      const sign=cy<60?1:-1;
      if(sign===1)cy=y+24;
      while(boxes.some((b,i)=>Math.abs(b.x-cx)<b.w+w && Math.abs(b.y-cy)<(i===0?cam.zoom*22:27)))cy+=sign*28;
      boxes.push({x:cx,y:cy,w});
      tag.style.transform='translate(calc(-50% + '+(cx-x)+'px),'+(cy-y-13)+'px)';
    }
    this.current=finds;
    for(const [id,m] of this.marks) if(!live.has(id)){ m.remove();this.marks.delete(id); }
  }
  private current:Find[]=[];
}
