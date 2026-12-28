import type Phaser from 'phaser';
import type { Direction } from '../../types/player';
import type { PlayerMotion } from './PlayerArt';

const KEY = 'island-actors';
type Graphics = Phaser.GameObjects.Graphics;
const WALK = 'island-walk';
const sprites = new WeakMap<Graphics, Phaser.GameObjects.Image>();

export function preloadActors(scene: Phaser.Scene) {
  scene.load.spritesheet('island-birds', './island/actors/birds.webp', {frameWidth:160,frameHeight:160});
  scene.load.spritesheet(WALK, './island/actors/castaway.webp', { frameWidth: 112, frameHeight: 168 });
  scene.load.spritesheet(KEY, './island/actors/islanders.webp', { frameWidth: 160, frameHeight: 160 });
}

// Keep the graphics object for contact shadows, status indicators and fallback art.
function actor(g: Graphics, frame: number, x: number, y: number, size: number, flip: boolean, texture = KEY) {
  let sprite = sprites.get(g);
  if (!sprite) {
    if (!g.scene?.textures.exists(KEY)) return;
    sprite = g.scene.add.image(x, y, texture, frame);
    sprites.set(g, sprite);
    g.once('destroy', () => {
      sprites.get(g)?.destroy();
      sprites.delete(g);
    });
  }
  if (sprite.texture.key !== texture) sprite.setTexture(texture,frame);
  else if (Number(sprite.frame.name) !== frame) sprite.setFrame(frame);
  if (sprite.depth !== g.depth) sprite.setDepth(g.depth);
  return sprite.setPosition(x, y).setVisible(g.visible).setFlipX(flip).setDisplaySize(size, size);
}

export function showActor(g: Graphics, visible: boolean) {
  g.setVisible(visible);
  sprites.get(g)?.setVisible(visible);
  if(!visible)shadows.get(g)?.setVisible(false);
}

function contactShadow(g: Graphics, x: number, y: number, width: number) {
  g.fillStyle(0x30200e, 0.13).fillEllipse(x + width * 0.11, y, width * 1.15, width * 0.42);
  g.fillStyle(0x201406, 0.21).fillEllipse(x, y, width * 0.85, width * 0.29);
}

// Five rendered views plus mirrored diagonals and side view.
export function castawayFrame(heading: number, motion: PlayerMotion, gather: number, time: number) {
  const view = Math.round(heading * 4 / Math.PI);
  const cycle = Math.floor(motion.phase * 24);
  // Match the leading leg at takeoff and when planting both feet.
  const weight = Math.round(motion.walk * 5);
  const settle = 64 + (weight - 1) * 12 + Math.floor(cycle / 2);
  const frame = gather > 0 && gather < 1 ? 49 + Math.round(gather * 14)
    : motion.work > .5 ? 49 + Math.floor(time % 900 / 60)
    : weight === 5 ? cycle + (motion.run > .5 ? 24 : 0)
    : weight > 0 ? settle : 48;
  return { row: Math.abs(view), flip: view < 0, frame };
}

export function drawCastaway(g: Graphics, x: number, y: number, pose: {
  direction: Direction; heading: number; motion: PlayerMotion; time: number; gather: number; carry: boolean; rise: number;
}) {
  const { direction, motion, time, gather, carry, rise } = pose;
  if (!g.scene.textures.exists(WALK)) return false;
  const { row, flip, frame } = castawayFrame(pose.heading, motion, gather, time);
  const feet = y + 14;
  const lift = .45 * Math.sin(time / 570) * (1 - motion.walk);
  const sprite = actor(g, row * 112 + frame, x, feet - 23 * rise - lift, 44, flip, WALK);
  if (!sprite) return false;
  sprite.setDisplaySize(44, 66);
  sprite.setRotation((1 - rise) ** 1.65 * Math.PI / 2);
  contactShadow(g, x, feet, 21 + (1 - rise) * 29);
  if (carry) {
    const side = direction === 'left' ? -1 : 1;
    g.fillStyle(0x5c3720).fillRoundedRect(x + side * 9 - 8, y - 9 - lift, 16, 8, 2);
    g.lineStyle(2, 0xd5b26d).lineBetween(x + side * 9, y - 9 - lift, x + side * 9, y - 1 - lift);
  }
  return true;
}

const shadows=new WeakMap<Graphics, Phaser.GameObjects.Image>();
export function bird(g:Graphics, x:number, y:number, frame:number, angle:number, height:number, perched=false, flip=false) {
  const size=perched?62:frame>=24?49:53;
  const sprite=actor(g,frame,x,y,size,flip,'island-birds');
  if(!sprite)return;
  sprite.setRotation(angle);
  let shade=shadows.get(g);
  if(!shade){
    const instance=g.scene.add.image(x,y,'island-birds',frame).setTint(0x17130e).setDepth(1.7);
    shadows.set(g,instance);
    g.once('destroy',()=>instance.destroy());
    shade=instance;
  }
  shade.setVisible(!perched && g.visible).setFrame(frame).setPosition(x+height*.31,y+height)
    .setDisplaySize(size*.84,size*.53).setRotation(angle).setFlipX(flip).setAlpha(Math.max(.09,.27-height*.0013));
}

interface Animal {
  px: number; py: number; g: Graphics; state: string; facingLeft: boolean; stateTimer: number;
}

export function drawBeachAnimal(a: Animal, kind: 'turtle' | 'crab') {
  const turtle = kind === 'turtle';
  const hiding = a.state === 'hiding';
  const step = Math.floor(Math.abs(a.stateTimer) / (turtle ? 350 : 130)) % 2;
  const frame = turtle ? (a.state === 'wander' ? 16 + step : 15)
    : a.state === 'flee' ? 20 : a.state === 'wander' ? 18 + step : 18;
  const size = turtle ? (hiding ? 28 : 36) : 22;
  const sprite = actor(a.g, frame, a.px, a.py, size, a.facingLeft);
  if (!sprite) return false;
  // The head is on the right of the unmirrored resting frame.
  if (hiding) sprite.setCrop(10, 35, 101, 72);
  else sprite.setCrop();
  a.g.setPosition(a.px, a.py);
  contactShadow(a.g, 0, turtle ? 6 : 5, size * 0.85);
  return true;
}

export function drawWildBoar(a: Animal & { health: number; hitFlash: number }) {
  const dead = a.state === 'dead';
  const running = a.state === 'chase' || a.state === 'wary';
  const stride = running && a.g.scene.time.now % 320 < 160;
  const frame = a.state === 'attack' || dead ? 14 : stride ? 13 : 12;
  const sprite = actor(a.g, frame, a.px, a.py + (dead ? 7 : stride ? -2 : 0), 56, a.facingLeft);
  if (!sprite) return false;
  sprite.setTint(dead ? 0xb9a594 : a.hitFlash > 0 ? 0xff6868 : 0xffffff);
  if (dead) sprite.setFlipY(true).setDisplaySize(56, 28);
  const g = a.g.setPosition(a.px, a.py);
  contactShadow(g, 0, 15, 42);
  if (dead) return true;
  if (a.state === 'wary') {
    g.fillStyle(0xf9650a).fillTriangle(-4, -26, 4, -26, 1, -35);
    g.fillStyle(0xffdf78).fillTriangle(-2, -26, 2, -26, -1, -32);
  }
  if (a.health < 60 || a.state === 'chase' || a.state === 'attack') {
    const hp = Math.max(0, a.health / 60);
    g.fillStyle(0x000000, 0.6).fillRect(-16, -25, 32, 5);
    g.fillStyle(hp > 0.5 ? 0x78b55a : hp > 0.25 ? 0xeeaa00 : 0xee2222)
      .fillRect(-15, -24, Math.round(30 * hp), 3);
  }
  return true;
}
