import { artHash } from './TerrainArt';
import type { Tile } from '../../types/world';
import type Phaser from 'phaser';

type Context = CanvasRenderingContext2D;

export function stream(t?: Tile) {
  return t?.landscape === 'river' || t?.landscape === 'falls' || t?.landscape === 'ford';
}

export function fallsHead(tiles: Tile[][], x: number, y: number) {
  return tiles[y]?.[x]?.landscape === 'falls' &&
    tiles[y - 1]?.[x]?.landscape !== 'falls' && tiles[y][x - 1]?.landscape !== 'falls';
}

function haze(ctx: Context, x: number, y: number, w: number, h: number, color: string) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(w,h);
  const fade = ctx.createRadialGradient(0,0,0,0,0,1);
  fade.addColorStop(0, color);
  fade.addColorStop(1, color.slice(0,7)+'00');
  ctx.fillStyle = fade;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

// Clip smooth, waterworn stones from different regions of the rock atlas.
function stone(ctx: Context, atlas: HTMLImageElement, x: number, y: number,
               w: number, h: number, seed: number) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(((seed%23)-11)*.035);
  ctx.scale(w,h);
  ctx.fillStyle='#061d2190';
  ctx.beginPath();
  ctx.ellipse(.08,.27,.54,.42,0,0,Math.PI*2);
  ctx.fill();
  ctx.beginPath();
  for(let i=0;i<10;i++) {
    const angle=i*Math.PI/5;
    const r=.35+((seed>>>(2*i))&7)*.02;
    ctx.lineTo(Math.cos(angle)*r,Math.sin(angle)*r);
  }
  ctx.closePath();
  ctx.clip();
  if(seed%3===0)ctx.drawImage(atlas, 186+seed%91,248+((seed>>>8)%45),128,89,-.5,-.5,1,1);
  else ctx.drawImage(atlas, 911+seed%52,808+((seed>>>8)%68),127,96,-.5,-.5,1,1);
  const glaze=ctx.createLinearGradient(-.08,-.46,.08,.42);
  glaze.addColorStop(0,'#ffecb368');
  glaze.addColorStop(.4,'#48605d31');
  glaze.addColorStop(1,'#0b2028bb');
  ctx.fillStyle=glaze;
  ctx.fillRect(-.5,-.5,1,1);
  ctx.restore();
}

// The waterfall covers three cells in both directions. All dimensions below
// are in tile units so the same crest, spray and shadows meet across patches.
function waterfall(ctx: Context, atlas: HTMLImageElement, x:number,y:number) {
  ctx.save();
  ctx.translate(x+1.5,y);
  haze(ctx,0,1.48,2.1,1.85,'#041d22e3');
  ctx.drawImage(atlas,0,153,622,292,-1.84,-.23,3.68,2.32);
  ctx.drawImage(atlas,0,153,622,292,-1.89,.57,3.78,1.89);
  for(const sign of [-1,1]) {
    ctx.save();
    ctx.scale(sign,1);
    ctx.drawImage(atlas,630,153,622,292,.67,-.17,1.67,1.74);
    if(sign===1)ctx.drawImage(atlas,702,735,466,377,.83,.88,1.56,1.65);
    else ctx.drawImage(atlas,0,153,622,292,.75,1.07,1.42,1.27);
    ctx.restore();
  }
  haze(ctx,0,2.52,1.89,.91,'#63e1dded');
  const curtain=ctx.createLinearGradient(0,0,0,2.45);
  curtain.addColorStop(0,'#62bcb000');
  curtain.addColorStop(.15,'#a5e5e8');
  curtain.addColorStop(.26,'#efffff');
  curtain.addColorStop(.45,'#7fbbd6');
  curtain.addColorStop(.84,'#c7ebf3');
  curtain.addColorStop(1,'#f1ffff');
  ctx.lineCap='round';
  for(let i=0;i<185;i++){
    const seed=artHash(x,y,i);
    const u=i/92-1;
    const spread=u*.71+.035*Math.sin(u*19)+.034*Math.cos(u*11);
    const end=2.38+(seed%23)*.008;
    ctx.strokeStyle=i%4 ? curtain : '#faffff';
    ctx.globalAlpha=(.16+(seed%47)*.01)*(.75+.23*Math.cos(u*18)+.22*Math.sin(u*7));
    ctx.lineWidth=.009+((seed>>>9)%32)*.0015;
    ctx.beginPath();
    ctx.moveTo(u*.81,.18+((seed>>>14)%19)*.007);
    ctx.bezierCurveTo(spread,.32,spread,.58,u*.86+.086*Math.sin(u*12)+.06*(seed%3-1),end);
    ctx.stroke();
  }
  ctx.globalAlpha=1;
  for(let i=0;i<110;i++){
    const seed=artHash(x,y,200+i);
    const u=(seed%221)*.01-1.10;
    const v=2.43+((seed>>>10)%61)*.01-.3;
    haze(ctx,u,v,.12+(seed%23)*.008,.07+(seed%13)*.009,'#f0ffff8f');
  }
  for(const sign of [-1,1]) {
    if(sign===1)ctx.drawImage(atlas,702,735,466,377,.88,1.96,1.04,.78);
    else ctx.drawImage(atlas,630,153,622,292,-2.16,1.83,1.48,.67);
  }
  ctx.restore();
}

export function paintShore(ctx:Context,atlas:HTMLImageElement,tiles:Tile[][],
                           tx:number,ty:number,side:number,size:number,scale:number){
  ctx.save();
  const stride=size*scale;
  ctx.setTransform(stride,0,0,stride,1-tx*stride,1-ty*stride);
  const falls: Tile[]=[];
  for(let y=ty-4;y<=ty+side+1;y++) for(let x=tx-4;x<=tx+side+1;x++){
    const tile=tiles[y]?.[x];
    if(!tile?.landscape)continue;
    if(fallsHead(tiles,x,y))falls.push(tile);
    if(x<tx-2 || y<ty-2)continue;
    const seed=artHash(x,y);
    const u=x+.19+(seed%62)/100,v=y+.17+((seed>>>9)%66)/100;
    switch(tile.landscape){
      case 'ford':
        for(let i=0;i<2;i++) {
          const s=artHash(x,y,i);
          const second=tiles[y-1]?.[x]?.landscape==='ford';
          const dy=second ? .21 : .76;
          stone(ctx,atlas,x+.23+i*.5+(s%15-7)*.01,y+dy+.01*((s>>>8)%35-17),
            .43+s%23*.01,.23+(s>>>10)%17*.01,s);
        }
        break;
      case 'river':
        for(const sign of [-1,1]){
          if(stream(tiles[y]?.[x+sign]) || tiles[y]?.[x+sign]?.type==='water')continue;
          const bank=x+.5+sign*.58;
          haze(ctx,bank,v,.39,.87,'#0b30298a');
          if(seed%4===0)continue;
          const center=((seed>>>8)%83)*.01;
          if(seed%5===1)ctx.drawImage(atlas,702,735,466,377,bank-.36,y+center-.28,.72,.56);
          for(let i=0;i<2+seed%5;i++){
            const s=artHash(x,y,sign*21+i);
            const w=.06+(s%23)*.014;
            stone(ctx,atlas,bank+(s%49-24)*.01,y+center+((s>>>8)%47-23)*.01,w,w*.69,s);
          }
        }
        break;
      case 'rock': {
        haze(ctx,u,v,1.15,.84,'#1c323866');
        for(let i=0;i<seed%5;i++){
          const s=artHash(x,y,i);
          const w=.09+s%31*.012;
          stone(ctx,atlas,x+(s%101)*.01,y+((s>>>8)%101)*.01,w,w*.68,s);
        }
        break;
      }
      case 'lagoon':
      case 'reef': {
        const reef=tile.landscape==='reef';
        if(!reef && seed%8)break;
        ctx.save();
        ctx.globalAlpha=reef ? .65 : .26;
        haze(ctx,u,v,.89,.67,'#185548cf');
        for(let i=0;i<6;i++){
          const s=artHash(x,y,i);
          const w=.1+s%37*.013;
          stone(ctx,atlas,u+(s%95-47)*.01,v+((s>>>9)%73-36)*.01,w,w*.71,s);
        }
        haze(ctx,u,v,.82,.59,'#079a9fd0');
        ctx.restore();
        if(reef && seed%5===0)stone(ctx,atlas,u,v,.64,.41,seed);
        break;
      }
    }
  }
  for(const tile of falls)waterfall(ctx,atlas,tile.x,tile.y);
  ctx.restore();
}

export function cascade(g:Phaser.GameObjects.Graphics,x:number,y:number,size:number,t:number){
  const cx=(x+1.5)*size,base=(y+2.42)*size;
  for(let i=0;i<58;i++){
    const seed=artHash(x,y,i);
    const u=(seed%200-100)*.01;
    const f=(t*(1.15+(seed%21)*.017)+(seed%149)/149)%1;
    const px=cx+u*(.68+f*.14)*size,py=base-(1-f*f)*1.91*size;
    g.lineStyle((.014+seed%8*.004)*size,0xefffff,.38*Math.sin(f*Math.PI));
    g.lineBetween(px,py,px+u*.01*size,py+(.09+f*.19)*size);
    g.fillStyle(0xeeffff,.56*(1-f));
    g.fillCircle(cx+u*(.7+f*.57)*size,base+(.16*f-.32*Math.sin(f*Math.PI))*size,.026*size);
  }
  for(let i=0;i<3;i++){
    const f=(t*.68+i/3)%1;
    g.lineStyle(.026*size,0xeaffff,.46*(1-f));
    g.strokeEllipse(cx,base,(1.8+1.17*f)*size,(.32+f*.8)*size);
  }
}
