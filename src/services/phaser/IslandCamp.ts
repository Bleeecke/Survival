import type Phaser from 'phaser';

// Alpha bounds within camp.png, display width in world units and ground offset.
const camp: Record<string, [number, number, number, number, number, number]> = {
  palm_shelter: [0, 0, 433, 410, 98, 9],
  arbeitsplatz: [439, 80, 383, 286, 58, 4],
  workbench: [439, 80, 383, 286, 58, 4],
  campfire: [864, 122, 373, 252, 37, 3],
  sleeping_spot: [11, 508, 400, 276, 35, 0],
  storage_box: [452, 490, 350, 282, 36, 1],
  log_cabin: [0, 857, 433, 369, 110, 8],
  farm_plot: [843, 912, 407, 304, 39, 0],
};

export function paintStructure(g: Phaser.GameObjects.Graphics, type: string, cx: number, base: number, preview=false) {
  if (!Object.hasOwn(camp, type) || !g.scene.textures.exists('island-camp')) return false;
  const [x,y,w,h,width,offset] = camp[type];
  const sheet = g.scene.textures.get('island-camp');
  if (!sheet.has(type)) sheet.add(type, 0, x,y,w,h);
  const bottom = base + offset;
  for (let i=0; i<6; i++) {
    g.fillStyle(0x291e0d, 0.075);
    g.fillEllipse(cx + width * .07, bottom - width * .2, width * (1.14 - i*.07), width * (.52 - i*.05));
  }
  const image = g.scene.add.image(cx, bottom, sheet, type)
    .setOrigin(.5, 1).setScale(width/w).setDepth(g.depth + .1);
  if(preview)image.setAlpha(.6);
  g.once('destroy', () => image.destroy());
  return true;
}
