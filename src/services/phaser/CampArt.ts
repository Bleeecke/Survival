import type Phaser from 'phaser';
import { buildWidth } from '../../data/construction';

type Graphics = Phaser.GameObjects.Graphics;
type Point = [number, number];

const SHELTERS = new Set(['palm_shelter', 'wooden_shelter', 'log_cabin']);
const EARTH_SHADOW = 0x22342b;

function polygon(g: Graphics, color: number, ...points: Point[]) {
  g.fillStyle(color);
  g.beginPath();
  g.moveTo(...points[0]);
  for (const point of points.slice(1)) g.lineTo(...point);
  g.closePath();
  g.fillPath();
}

function line(g: Graphics, color: number, width: number, a: Point, b: Point, alpha = 1) {
  g.lineStyle(width, color, alpha);
  g.lineBetween(...a, ...b);
}

function mix(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function timber(g: Graphics, a: Point, b: Point, width: number) {
  line(g, 0x443626, width + 1, a, b);
  line(g, 0x886446, width, a, b);
  line(g, 0xc3a475, 0.8, [a[0] - 0.45, a[1] - 0.55], [b[0] - 0.45, b[1] - 0.55]);
}

function stone(g: Graphics, x: number, y: number, w: number, h: number, variation: number) {
  const top = [0x9b9b81, 0xb5ab8e, 0x848e7a][variation % 3];
  polygon(g, 0x4a5145, [x - w * 0.52, y], [x - w * 0.24, y - h * 0.72], [x + w * 0.31, y - h * 0.79], [x + w * 0.52, y - h * 0.24], [x + w * 0.25, y + h * 0.23], [x - w * 0.29, y + h * 0.22]);
  polygon(g, top, [x - w * 0.44, y - h * 0.15], [x - w * 0.24, y - h * 0.72], [x + w * 0.31, y - h * 0.79], [x + w * 0.42, y - h * 0.35], [x + w * 0.13, y - h * 0.17]);
  line(g, 0xd4c4a0, 0.55, [x - w * 0.22, y - h * 0.58], [x + w * 0.19, y - h * 0.66], 0.67);
}

function drawBedding(g: Graphics, cx: number, base: number, raised: boolean, progress = 1) {
  g.fillStyle(EARTH_SHADOW, 0.34);
  g.fillEllipse(cx + 1.4, base - 7, 26, 19);
  if (raised) {
    for (const dx of [-11, 9]) timber(g, [cx + dx, base - 8], [cx + dx, base], 2.65);
    timber(g, [cx - 11, base - 6], [cx + 11, base - 6], 2.55);
    timber(g, [cx + 11, base - 6], [cx + 13, base - 27], 2.55);
    base -= 5;
  }
  const leftHead: Point = [cx - 6.6, base - 24];
  const rightHead: Point = [cx + 9.1, base - 24.7];
  const leftFoot: Point = [cx - 11.6, base - 1.9];
  const rightFoot: Point = [cx + 8.5, base - 2.3];
  const longLeft = mix(leftHead, leftFoot, progress);
  const longRight = mix(rightHead, rightFoot, progress);
  polygon(g, 0x4e5331, leftHead, rightHead, longRight, longLeft);
  const shades = [0x7d8c50, 0xa2a466, 0x71834d, 0x9a975a, 0x899455];
  const rows = 15;
  for (let i = 0; i < Math.ceil(rows * progress); i++) {
    const t = i / rows, end = Math.min(progress, (i + 1.2) / rows);
    const a = mix(leftHead, leftFoot, t), b = mix(rightHead, rightFoot, t);
    const c = mix(rightHead, rightFoot, end), d = mix(leftHead, leftFoot, end);
    a[0] -= (i * 3 % 5) * 0.32;
    c[0] += (i % 3) * 0.45;
    polygon(g, shades[i % shades.length], a, b, c, d);
    line(g, i % 2 ? 0xbdb481 : 0x65713e, 0.7, mix(a, b, 0.08), mix(d, c, 0.86), 0.84);
  }
  for (const fraction of [0.09, 0.42, 0.84]) {
    line(g, 0x54583a, 0.9, mix(leftHead, rightHead, fraction), mix(longLeft, longRight, fraction), 0.86);
  }
  if (progress < 0.75) return;
  // A roll of bundled leaves marks the head end, even at the normal camera zoom.
  g.fillStyle(0x3c492d, 0.75);
  g.fillEllipse(cx + 0.9, base - 18.5, 15, 6);
  polygon(g, 0x746345, [cx - 5.4, base - 19.8], [cx - 3.9, base - 23.8], [cx + 7.6, base - 24.8], [cx + 9.9, base - 21.7], [cx + 7.4, base - 18.6], [cx - 4.2, base - 17.9]);
  polygon(g, 0xc6b483, [cx - 5.1, base - 20.6], [cx - 3.9, base - 23.8], [cx + 7.6, base - 24.8], [cx + 8.7, base - 22.4], [cx + 4.6, base - 20.4], [cx - 4.3, base - 19.6]);
  for (const dx of [-2.7, 5.9]) line(g, 0x716342, 0.85, [cx + dx, base - 24.2], [cx + dx - 0.6, base - 18.5]);
}

function drawShelter(g: Graphics, type: string, x: number, base: number, width: number, progress = 1) {
  const palm = type === 'palm_shelter';
  const cabin = type === 'log_cabin';
  const depthX = Math.min(19, width * 0.2);
  const backY = base - (palm ? 9 : 13);
  const postHeight = palm ? 21 : cabin ? 27 : 24;
  const left = x + 5, right = x + width - depthX - 6;
  const middle = (left + right) / 2;
  const frontRidge: Point = [middle, base - postHeight - (palm ? 20 : 26)];
  const rearRidge: Point = [middle + depthX, frontRidge[1] + backY - base];
  const frontLeft: Point = [left - 3, base - postHeight];
  const frontRight: Point = [right + 3, base - postHeight + 1];
  const backRight: Point = [frontRight[0] + depthX, frontRight[1] + backY - base];

  g.fillStyle(EARTH_SHADOW, 0.34);
  g.fillEllipse(x + width * 0.54, base - 2, width - 2, 14);
  polygon(g, 0x645d3b, [left, base], [right, base], [right + depthX, backY], [left + depthX, backY]);
  timber(g, [left + depthX, backY], [left + depthX, backY - postHeight], 2.8);
  if (progress > 0.22) timber(g, [right + depthX, backY], [right + depthX, backY - postHeight], 3.1);
  if (progress > 0.29) timber(g, [left, base], [left, base - postHeight], 3.6);
  if (progress > 0.35) timber(g, [right, base], [right, base - postHeight], 3.8);
  if (progress < 0.45) return;

  if (palm) {
    polygon(g, 0x353c29, [left + 1, base - 1], [right - 1, base - 1], [right - 1, base - postHeight + 1], [middle, frontRidge[1] + 4], [left + 1, base - postHeight + 1]);
    drawBedding(g, left + (right - left) * 0.59, base - 1.65, false, 0.84);
  } else {
    polygon(g, 0x594432, [right, base], [right + depthX, backY], [right + depthX, backY - postHeight], [right, base - postHeight]);
    polygon(g, 0x967154, [left, base], [right, base], [right, base - postHeight], [middle, frontRidge[1] + 3], [left, base - postHeight]);
    for (let row = 1; row < postHeight / 3.3; row++) {
      const y = base - row * 3.3;
      line(g, 0x59432e, 0.95, [left + 1, y], [right - 1, y + 0.15]);
      line(g, cabin ? 0xc2976b : 0xb58a5d, 0.65, [left + 2.5, y + 0.85], [right - 2, y + 0.85]);
      line(g, 0x392f24, 0.85, [right, y], [right + depthX, y + backY - base]);
    }
    const doorX = middle - (cabin ? 3 : 1);
    polygon(g, 0x292d24, [doorX - 6, base], [doorX + 7, base], [doorX + 7, base - 15], [doorX - 6, base - 15]);
    timber(g, [doorX - 7, base - 1], [doorX - 7, base - 16], 1.65);
    timber(g, [doorX - 7, base - 16], [doorX + 7, base - 16], 1.65);
    if (cabin && width > 64) {
      g.fillStyle(0x4f3d2c); g.fillRect(right - 23, base - 17, 12, 9);
      g.fillStyle(0x293229); g.fillRect(right - 22, base - 16, 10, 7);
      line(g, 0xa88155, 1, [right - 17, base - 16], [right - 17, base - 9]);
    }
  }

  timber(g, frontLeft, frontRidge, 3.35);
  timber(g, frontRidge, frontRight, 3.35);
  timber(g, frontRidge, rearRidge, 2.65);
  if (progress < 0.62) return;

  const courses = palm ? 12 : 11;
  const cover = Math.min(1, (progress - 0.58) / 0.42);
  const roofPalette = palm ? [0x727d47, 0x8e9856, 0x687746, 0x838752] : cabin ? [0x654b35, 0x8f6849, 0x755a41] : [0x6a7148, 0x818756, 0x6a7950];
  for (let row = 0; row < Math.ceil(courses * cover); row++) {
    const from = row / courses, to = Math.min(cover, (row + 1.25) / courses);
    const a = mix(frontRidge, frontRight, from), b = mix(rearRidge, backRight, from);
    const c = mix(rearRidge, backRight, to), d = mix(frontRidge, frontRight, to);
    polygon(g, roofPalette[row % roofPalette.length], a, b, c, d);
    line(g, palm ? 0xb5ad72 : 0xb5916b, 0.66, mix(a, b, 0.08), mix(a, b, 0.86), 0.7);
    line(g, 0x3e4930, 0.75, d, c, 0.67);
    if (row % 2 === 0) line(g, palm ? 0x525b37 : 0x4a4833, 0.75, mix(a, b, 0.58), mix(d, c, 0.6));
  }
  // The face remains open on the palm shelter, while the roof projects behind it.
  timber(g, frontLeft, frontRidge, 2.25);
  timber(g, frontRidge, mix(frontRidge, frontRight, cover), 2.15);
  if (progress > 0.89) line(g, 0xb9a172, 1.15, mix(frontRidge, rearRidge, 0.13), mix(frontRidge, rearRidge, 0.93));
}

function drawFirepit(g: Graphics, cx: number, base: number, progress = 1) {
  g.fillStyle(EARTH_SHADOW, 0.33); g.fillEllipse(cx + 1, base - 3, 29, 13);
  g.fillStyle(0x514839); g.fillEllipse(cx, base - 5.5, 21, 12);
  const ring: Point[] = [[-9, -9], [-4, -12], [2, -13], [8, -11], [11, -7], [-11, -6], [-8, -3], [-3, -1.5], [3, -1.7], [9, -3.2]];
  const count = Math.ceil(ring.length * progress);
  for (let i = 0; i < Math.min(6, count); i++) stone(g, cx + ring[i][0], base + ring[i][1], 6, 4.8, i);
  if (progress > 0.65) {
    timber(g, [cx - 6, base - 9], [cx + 6, base - 4], 2.45);
    timber(g, [cx + 5, base - 10], [cx - 4, base - 4.9], 2.35);
    g.fillStyle(0x39362a); g.fillEllipse(cx + 0.4, base - 6.2, 5, 2.7);
  }
  for (let i = 6; i < count; i++) stone(g, cx + ring[i][0], base + ring[i][1], 6.2, 5.15, i);
}

function drawWorkplace(g: Graphics, cx: number, base: number, progress = 1) {
  g.fillStyle(EARTH_SHADOW, 0.3); g.fillEllipse(cx + 1, base - 4, 28, 12);
  polygon(g, 0x66754a, [cx - 12, base - 4], [cx - 8, base - 18], [cx + 9, base - 19], [cx + 13, base - 6], [cx + 9, base - 2]);
  for (let i = 0; i < 7; i++) line(g, i % 2 ? 0xa19a62 : 0x526443, 0.7, [cx - 9 + i * 2.65, base - 5], [cx - 7 + i * 2.4, base - 17]);
  if (progress > 0.32) stone(g, cx - 1, base - 8, 19.5, 9, 0);
  if (progress < 0.78) return;
  stone(g, cx + 7, base - 14, 5.6, 4.8, 2);
  polygon(g, 0x425855, [cx - 8, base - 12], [cx - 3, base - 14], [cx + 1, base - 10], [cx - 6, base - 9]);
  line(g, 0xb1b5a3, 0.7, [cx - 7, base - 11.8], [cx - 3, base - 13.4]);
  for (let i = 0; i < 3; i++) line(g, 0xc0ad74, 0.8, [cx + 4 + i, base - 4], [cx + 8 + i, base - 7 - i * 0.35]);
}

function drawCampPhase(g: Graphics, type: string, x: number, base: number, size: number, width: number, progress: number) {
  const cx = x + size / 2;
  if (type === 'sleeping_spot' || type === 'bed') drawBedding(g, cx, base, type === 'bed', progress);
  else if (SHELTERS.has(type)) drawShelter(g, type, x, base, width, progress);
  else if (type === 'campfire') drawFirepit(g, cx, base, progress);
  else if (type === 'arbeitsplatz') drawWorkplace(g, cx, base, progress);
  else return false;
  return true;
}

export function drawCamp(g: Graphics, type: string, x: number, base: number, size: number, tilesWide = buildWidth(type)): boolean {
  return drawCampPhase(g, type, x, base, size, size * tilesWide, 1);
}

export function drawConstruction(g: Graphics, x: number, y: number, width: number, size: number, progress: number, paused: boolean, type = '') {
  const completion = Math.max(0, Math.min(1, progress));
  const step = Math.floor(completion * 20);
  const base = y + size - 2;
  if (step === 0) {
    g.fillStyle(0x9c8860, 0.24);
    g.fillRoundedRect(x + 2, y + 3, width - 4, size - 5, 3);
    for (const dx of [4, width - 4]) timber(g, [x + dx, y + 5], [x + dx, y + size - 3], 1.55);
    line(g, 0xc9bc93, 1, [x + 4, y + 8], [x + width - 4, y + 8], 0.75);
    line(g, 0x7b6142, 3, [x + 9, y + size - 9], [x + width - 8, y + 15]);
  } else if (!drawCampPhase(g, type, x, base, size, width, step / 20)) {
    for (let i = 0; i < Math.min(4, Math.ceil(step / 2)); i++) {
      const px = x + 5 + (width - 10) * i / 3;
      timber(g, [px, base], [px, base - 26], 3.6);
    }
    if (step >= 7) timber(g, [x + 5, base - 26], [x + width - 5, base - 26], 2.7);
  }
  g.fillStyle(0x24372f); g.fillRoundedRect(x + 3, y + size + 3, width - 6, 4, 2);
  g.fillStyle(paused ? 0xc5a563 : 0x9cb77e);
  g.fillRect(x + 4, y + size + 4, (width - 8) * completion, 2);
}
