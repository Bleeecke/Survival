import type Phaser from 'phaser';
import type { Direction } from '../../types/player';

export interface PlayerMotion {
  phase: number;
  walk: number;
  run: number;
  work: number;
}

export const STILL_PLAYER: PlayerMotion = { phase: 0, walk: 0, run: 0, work: 0 };

export function advancePlayerMotion(motion: PlayerMotion, distance: number, sprinting: boolean, working: boolean, delta: number): PlayerMotion {
  const blend = 1 - Math.exp(-delta / 72);
  const moving = distance > 0.01;
  const run = motion.run + ((moving && sprinting ? 1 : 0) - motion.run) * blend;
  return {
    phase: (motion.phase + distance / (32 + run * 13)) % 1,
    walk: motion.walk + ((moving ? 1 : 0) - motion.walk) * blend,
    run,
    work: motion.work + ((working ? 1 : 0) - motion.work) * blend,
  };
}

type Graphics = Pick<Phaser.GameObjects.Graphics, 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' |
  'fillPath' | 'fillStyle' | 'fillEllipse' | 'fillCircle' | 'lineBetween' | 'lineStyle'>;
type Point = [number, number];

const INK = 0x213032;
const SKIN = 0xd5a374;
const SKIN_LIGHT = 0xe9bc89;
const SKIN_SHADE = 0xa46e57;
const HAIR = 0x4c352a;

function footstep(phase: number, stride: number, lift: number) {
  // The foot travels back at constant speed during contact and arcs forward in the air.
  const contact = 0.59;
  if (phase < contact) return { travel: stride * (1 - 2 * phase / contact), lift: 0 };
  const swing = (phase - contact) / (1 - contact);
  const ease = swing * swing * (3 - 2 * swing);
  return { travel: stride * (2 * ease - 1), lift: Math.sin(swing * Math.PI) * lift };
}

interface PlayerPose {
  direction: Direction;
  motion: PlayerMotion;
  time: number;
  gather?: number;
  carry?: boolean;
  rise?: number;
}

export function drawPlayerArt(g: Graphics, cx: number, cy: number, pose: PlayerPose) {
  const { direction, motion, time, carry = false, rise = 1 } = pose;
  const side = direction === 'left' || direction === 'right';
  const back = direction === 'up';
  const forward = direction === 'left' || back ? -1 : 1;
  const gather = Math.sin(Math.PI * (pose.gather ?? 0));
  const work = motion.work * (0.62 + 0.38 * Math.cos(time * 0.011));
  const reach = carry ? 0.72 : Math.max(gather, work);
  const breath = Math.sin(time / 420) * 0.32 * (1 - motion.walk);
  const bob = -(Math.sin(motion.phase * Math.PI * 2) ** 2) * motion.walk * (0.9 + motion.run * 0.7);
  // Brace an arm, tuck the knees, then straighten the torso.
  const brace = Math.sin(Math.PI * rise) ** 2;
  const crouch = Math.sin(Math.PI * rise ** 1.8) ** 2;
  const bend = gather * 4.1 + work * 0.9 + crouch * 4.5;
  const lean = side ? forward * (motion.run * 2.1 + reach * 2.3) : brace * 1.6;
  const shoulderY = -4.7 + breath + bob + bend;
  const hipY = 4.2 + bob + bend * 0.35 + crouch * 1.5;
  const headY = shoulderY - 5.2;

  const angle = (1 - rise) ** 1.65 * Math.PI / 2;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const originY = cy + (1 - rise) * 7 - brace * 2;
  const project = ([x, y]: Point): Point => [cx + x * cos - y * sin, originY + x * sin + y * cos];

  function shape(color: number, ...vertices: Point[]) {
    g.fillStyle(color);
    g.beginPath();
    g.moveTo(...project(vertices[0]));
    for (let i = 1; i < vertices.length; i++) g.lineTo(...project(vertices[i]));
    g.closePath();
    g.fillPath();
  }

  function line(color: number, width: number, a: Point, b: Point) {
    g.lineStyle(width, color);
    g.lineBetween(...project(a), ...project(b));
  }

  function spot(color: number, x: number, y: number, radius: number) {
    g.fillStyle(color);
    g.fillCircle(...project([x, y]), radius);
  }

  function limb(a: Point, joint: Point, end: Point, upper: number, lower: number, width: number) {
    line(INK, width + 1.4, a, joint);
    line(INK, width + 0.9, joint, end);
    spot(INK, ...joint, (width + 1.1) / 2);
    line(upper, width, a, joint);
    spot(upper, ...joint, width / 2);
    line(lower, width - 0.5, joint, end);
  }

  g.fillStyle(0x162722, 0.24);
  g.fillEllipse(cx, cy + 10 * rise + 7 * (1 - rise), 19 + 10 * (1 - rise), 5 + 2 * (1 - rise));
  g.fillStyle(0x172924, 0.22);
  g.fillEllipse(cx, cy + 12.5 * rise + 7 * (1 - rise), 13, 2.8);

  function leg(sign: number, far: boolean) {
    const step = footstep((motion.phase + (sign > 0 ? 0.5 : 0)) % 1, (4.4 + motion.run * 2.2) * motion.walk, (2.1 + motion.run * 1.45) * motion.walk);
    const x = side ? sign * 1.9 : sign * 3.65;
    const fx = side ? x + forward * step.travel : x + sign * step.lift * 0.25;
    const fy = 13 - step.lift + (side ? (far ? -0.8 : 0.15) : forward * step.travel * 0.43);
    const knee: Point = [x + sign * crouch * 2.6 + (fx - x) * 0.55 + (side ? forward * (0.8 + step.lift * 0.45) : 0), (hipY + fy) / 2];
    limb([x, hipY], knee, [fx, fy - 1], far ? 0x2d4550 : 0x49606a, far ? 0x263e48 : 0x344c58, 3.8);
    line(far ? 0x4b6269 : 0x71868b, 0.75, [knee[0] - 0.55, knee[1] - 1.2], [fx - 0.55, fy - 2.1]);
    const toe = side ? fx + forward * 2.7 : fx;
    const shoe: Point[] = [[fx - 1.8, fy - 1.7], [fx + 1.8, fy - 1.7], [Math.max(fx + 2, toe + 1.1), fy + 0.05], [Math.max(fx + 1.6, toe + 0.8), fy + 1.45], [Math.min(fx - 1.7, toe - 0.8), fy + 1.45], [Math.min(fx - 2.1, toe - 1.1), fy + 0.15]];
    shape(0x2b2b26, ...shoe);
    line(far ? 0x5c4a38 : 0x7d6548, 1.1, [fx - 0.95, fy - 0.45], [toe + 0.95, fy + 0.05]);
  }

  function arm(sign: number, far: boolean) {
    const swing = Math.cos(motion.phase * Math.PI * 2 + sign * Math.PI / 2) * motion.walk * (2 + motion.run * 1.6) * (carry ? 0.18 : 1 - reach * 0.66);
    const shoulder: Point = [lean + sign * (side ? 2.35 : 5.9), shoulderY + 1.2];
    const handX = shoulder[0] + sign * 2 * brace + (side ? forward * (swing + reach * 5.5) : sign * (1.2 - reach * 3.3));
    const handY = shoulderY + 10.1 + (far ? -3 : 3.5) * brace + (side ? -Math.abs(swing) * 0.3 : swing * 0.48)
      + gather * 2.7 - (carry ? 2.8 : work * 2.35) + (far ? -0.55 : 0);
    const elbow: Point = [shoulder[0] + (handX - shoulder[0]) * 0.4 + (side ? -forward * 0.9 : sign * 1.35), shoulderY + 6.1];
    limb(shoulder, elbow, [handX, handY], far ? 0x3e6465 : 0x648a86, far ? SKIN_SHADE : SKIN, 3.25);
    spot(far ? SKIN_SHADE : SKIN, handX, handY, 1.45);
    if (!far) line(SKIN_LIGHT, 0.65, [elbow[0] - 0.6, elbow[1] + 0.65], [handX - 0.5, handY - 0.65]);
  }

  const farSign = side ? -forward : 1;
  leg(farSign, true);
  leg(-farSign, false);
  arm(farSign, true);
  const width = side ? 4.6 : 6.1;
  shape(INK, [lean - width, shoulderY - 0.4], [lean - 2.5, shoulderY - 1.4], [lean + 2.8, shoulderY - 1.4], [lean + width, shoulderY + 0.25], [width - 1.2, hipY + 1.1], [-width + 1, hipY + 1.7]);
  shape(0x456f72, [lean - width + 0.7, shoulderY + 0.3], [lean - 2.3, shoulderY - 0.7], [lean + 2.8, shoulderY - 0.8], [lean + width - 0.7, shoulderY + 0.85], [width - 1.8, hipY + 0.55], [-width + 1.7, hipY + 0.8]);
  shape(0x729695, [lean - width + 1.1, shoulderY + 0.75], [lean - 2.1, shoulderY - 0.65], [lean + 1.65, shoulderY - 0.6], [lean + 0.15, shoulderY + 2.5], [-1.4, hipY + 0.35], [-width + 2.1, hipY + 0.45]);
  line(0x335357, 0.85, [-width + 1.6, hipY - 0.12], [width - 1.6, hipY - 0.5]);
  if (!back) {
    shape(0x334f51, [lean - 2.2, shoulderY - 1.0], [lean + 2.3, shoulderY - 1.0], [lean + 0.55, shoulderY + 2.15], [lean - 0.55, shoulderY + 2.45]);
    line(0xa6b8a4, 0.65, [lean - 2.0, shoulderY - 0.65], [lean - 0.48, shoulderY + 1.65]);
    if (!side) shape(0x52777a, [1.65, shoulderY + 3.1], [4.1, shoulderY + 3.4], [3.8, shoulderY + 5.5], [1.7, shoulderY + 5]);
  } else {
    line(0xa0b2a0, 0.65, [lean - 3.6, shoulderY + 1], [lean + 3.6, shoulderY + 1.4]);
  }
  arm(-farSign, false);

  if (carry && !back) {
    const x = side ? lean + forward * 5 : 0;
    const y = shoulderY + 7.25;
    shape(0x3a3725, [x - 4.5, y - 2.1], [x + 3.5, y - 3.4], [x + 5.3, y + 1.3], [x - 3.3, y + 2.7]);
    line(0xa99b63, 1.55, [x - 3.1, y - 0.9], [x + 3.3, y - 1.85]);
    line(0xaca17b, 0.8, [x - 1.35, y - 2.45], [x - 0.1, y + 2.05]);
  }

  const hx = lean * 1.05;
  const headWidth = side ? 4.25 : 4.9;
  line(SKIN_SHADE, 2.65, [hx, headY + 2.4], [lean, shoulderY + 0.05]);
  shape(0x493b32, [hx - headWidth, headY - 2.6], [hx - 3.2, headY - 5.15], [hx + 1.4, headY - 5.85], [hx + headWidth, headY - 3.65], [hx + headWidth, headY + 1.7], [hx + 2.65, headY + 4.25], [hx - 1.6, headY + 4.6], [hx - headWidth, headY + 1.9]);
  shape(SKIN_SHADE, [hx - headWidth + 0.52, headY - 1.9], [hx - 2.25, headY - 3.85], [hx + 1.7, headY - 4.05], [hx + headWidth - 0.58, headY - 1.6], [hx + headWidth - 0.43, headY + 1.7], [hx + 1.65, headY + 3.6], [hx - 1.4, headY + 4.0], [hx - headWidth + 0.48, headY + 1.8]);
  if (!back) {
    const cheek = side ? hx + forward * 1.75 : hx - 0.5;
    shape(SKIN_LIGHT, [cheek - 2.35, headY - 2.8], [cheek + 2.0, headY - 2.65], [cheek + 2.55, headY + 0.6], [cheek + 1.25, headY + 2.8], [cheek - 1.0, headY + 3.35], [cheek - 2.5, headY + 0.15]);
    if (side) {
      spot(SKIN, hx - forward * 2.2, headY + 0.25, 1.15);
      shape(SKIN, [hx + forward * 3.65, headY - 1.05], [hx + forward * 5.15, headY + 0.48], [hx + forward * 3.3, headY + 1.15]);
    } else {
      line(SKIN_SHADE, 0.7, [hx + 0.1, headY + 0.4], [hx + 0.4, headY + 1.45]);
    }
  }
  const fringe = back ? 2.15 : side ? -0.25 : -1.12;
  shape(HAIR, [hx - headWidth, headY - 2.55], [hx - 3.45, headY - 5.1], [hx - 0.45, headY - 5.55], [hx + 1.05, headY - 6.15], [hx + 3.5, headY - 5.2], [hx + headWidth, headY - 3.45], [hx + headWidth - 0.45, headY + fringe], [hx + 1.55, headY + fringe - 0.75], [hx - 0.65, headY + fringe + 0.05], [hx - 2.1, headY + fringe - 0.42], [hx - headWidth + 0.35, headY + fringe + 1.4]);
  shape(0x76513a, [hx - 3.05, headY - 4.72], [hx + 0.9, headY - 5.38], [hx + 2.8, headY - 4.5], [hx + 0.05, headY - 4.0], [hx - 2.85, headY - 3.45]);
  if (!back) {
    const eyes = side ? [hx + forward * 2.3] : [hx - 1.75, hx + 1.85];
    const blink = rise < 0.22 || time % 4700 > 4585;
    for (const x of eyes) {
      if (blink) line(HAIR, 0.64, [x - 0.56, headY + 0.18], [x + 0.56, headY + 0.26]);
      else spot(0x372a23, x, headY + 0.12, 0.57);
    }
    const mouth = side ? hx + forward * 2.65 : hx + 0.05;
    line(0x925c4a, 0.67, [mouth - 0.9, headY + 2.3], [mouth + 0.7, headY + 2.35]);
  }
}
