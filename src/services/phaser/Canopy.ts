import type Phaser from 'phaser';

type Image = Phaser.GameObjects.Image;
type Layer = {
  source:Phaser.Textures.Texture;
  texture:Phaser.Textures.CanvasTexture;
  amount:number;
  x:number;
  y:number;
};

// A tree shares its original texture with its neighbours. Only overlapping
// crowns need their own temporary copy, and never modify the shared texture.
export class Canopy {
  private layers=new Map<Image,Layer>();
  private serial=0;
  private coverage=new WeakMap<HTMLCanvasElement,ImageData>();

  reveal(tree:Image, playerX:number, playerY:number, delta:number){
    let layer=this.layers.get(tree);
    if(layer && tree.texture!==layer.texture){
      this.release(tree,layer);
      layer=undefined;
    }
    const source=layer?.source ?? tree.texture;
    const dx=playerX-tree.x, dy=tree.y-playerY;
    if(!layer && (dy<=12 || dy>tree.displayHeight || Math.abs(dx)>tree.displayWidth))return;
    const art=source.getSourceImage() as HTMLCanvasElement;
    if(!art.getContext)return;
    const scale=tree.scaleX;
    const x=Math.round(tree.originX*art.width+dx/scale);
    const y=Math.round(tree.originY*art.height-(dy+14)/scale);
    const cutoff=art.height*.66;
    let covered=false;
    if(dy>12 && x>=0 && x<art.width && y>0 && y<cutoff){
      let pixels=this.coverage.get(art);
      if(!pixels){
        pixels=art.getContext('2d')!.getImageData(0,0,art.width,art.height);
        this.coverage.set(art,pixels);
      }
      let hits=0;
      for(const row of [-12,0,9])for(const col of [-5,0,5]){
        const u=Math.round(x+col/scale),v=Math.round(y+row/scale);
        if(u>=0 && u<art.width && v>=0 && v<cutoff && pixels.data[(v*art.width+u)*4+3]>165)hits++;
      }
      covered=hits>=2;
    }
    if(!covered && !layer)return;
    if(!layer){
      const texture=tree.scene.textures.createCanvas('crown-fade-'+this.serial++,art.width,art.height);
      if(!texture)return;
      layer={source,texture,amount:0,x,y};
      this.layers.set(tree,layer);
      tree.setTexture(texture.key);
    }
    const amount=Math.max(0,Math.min(1,layer.amount+(covered?1:-1)*delta/250));
    if(!amount){this.release(tree,layer);return}
    if(amount===layer.amount && x===layer.x && y===layer.y)return;
    layer.amount=amount;
    if(covered){layer.x=x;layer.y=y}
    const ctx=layer.texture.context;
    ctx.clearRect(0,0,art.width,art.height);
    ctx.drawImage(art,0,0);
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,art.width,cutoff);ctx.clip();
    ctx.translate(layer.x,layer.y);
    ctx.scale(22/scale,34/scale);
    const mask=ctx.createRadialGradient(0,0,0,0,0,1);
    mask.addColorStop(0,'black');mask.addColorStop(.48,'black');mask.addColorStop(1,'transparent');
    ctx.globalCompositeOperation='destination-out';
    ctx.globalAlpha=.32*amount;
    ctx.fillStyle=mask;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
    layer.texture.refresh();
  }

  private release(tree:Image,layer:Layer){
    if(tree.scene && tree.texture===layer.texture) tree.setTexture(layer.source.key);
    layer.texture.manager.remove(layer.texture.key);
    this.layers.delete(tree);
  }

  clean(all=false){
    for(const [tree,layer] of this.layers)if(all || !tree.scene || !tree.visible)this.release(tree,layer);
  }
}
