const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ArtGraphics } = require('../scripts/art-graphics.cjs');
const { drawTerrain, drawTerrainEdges, isLowShore, TERRAIN_COLORS } = require('../src/services/phaser/TerrainArt.ts');
const { drawResourceArt, RESOURCE_ART_TYPES } = require('../src/services/phaser/ResourceArt.ts');
const { SpriteFactory } = require('../src/services/phaser/SpriteFactory.ts');
const { advancePlayerMotion, drawPlayerArt, STILL_PLAYER } = require('../src/services/phaser/PlayerArt.ts');
const { drawCamp, drawConstruction } = require('../src/services/phaser/CampArt.ts');
const { collectCliffEdges, connectCliffEdges, cliffSurface, drawCliffs } = require('../src/services/phaser/CliffArt.ts');
const fs = require('node:fs');
const ts = require('typescript');
const { buildTrails, drawTrails } = require('../src/services/phaser/TrailArt.ts');

test('player gait follows distance, blends to a stop and draws each facing and activity within its footprint', () => {
  const walk = advancePlayerMotion(STILL_PLAYER, 8, false, false, 80);
  const sprint = advancePlayerMotion(walk, 4, true, false, 20);
  const stop = advancePlayerMotion(sprint, 0, false, true, 80);
  assert.ok(walk.phase > 0 && walk.walk > 0 && walk.run === 0);
  assert.ok(sprint.phase > walk.phase && sprint.run > 0);
  assert.equal(stop.phase, sprint.phase);
  assert.ok(stop.walk > 0 && stop.walk < sprint.walk && stop.work > 0);
  const poses = [
    { motion: STILL_PLAYER }, { motion: walk }, { motion: sprint }, { motion: stop },
    { motion: STILL_PLAYER, gather: 0.5 }, { motion: walk, carry: true },
    { motion: STILL_PLAYER, rise: 0 }, { motion: STILL_PLAYER, rise: 0.6 },
  ];
  for (const direction of ['down', 'up', 'left', 'right']) {
    const renders = poses.map(pose => {
      const graphics = new ArtGraphics();
      drawPlayerArt(graphics, 32, 32, { direction, time: 190, ...pose });
      assert.ok(graphics.bounds.every(([x, y]) => x >= 12 && x <= 52 && y >= 12 && y <= 52), direction);
      return graphics.svg(64, 64);
    });
    assert.equal(new Set(renders).size, poses.length);
  }
});

test('subtle trails connect water to ramps without crossing blockers or unmarked cliffs', () => {
  const tiles = Array.from({ length: 14 }, (_, y) => Array.from({ length: 14 }, (_, x) => ({
    x, y, type: 'grass', walkable: x > 0 && y > 0 && x < 13 && y < 13,
    elevation: y < 6 ? 2 : 1, isRamp: y === 5 && x === 7,
  })));
  const resources = [{ type: 'puddle', x: 7, y: 10 }, { type: 'stone', x: 7, y: 8 }];
  const before = JSON.stringify({ tiles, resources });
  const trails = buildTrails(tiles, resources);
  assert.deepEqual(buildTrails(tiles, resources), trails);
  assert.ok(trails.some(t => [t.from, t.to].some(p => p.x === 7 && p.y === 10)));
  for (const { from, to } of trails) {
    assert.equal(Math.abs(from.x - to.x) + Math.abs(from.y - to.y), 1);
    const a = tiles[from.y][from.x], b = tiles[to.y][to.x];
    assert.ok(a.walkable && b.walkable);
    assert.ok(a.elevation === b.elevation || (Math.abs(a.elevation - b.elevation) === 1 && (a.isRamp || b.isRamp)));
    assert.ok(![from, to].some(p => p.x === 7 && p.y === 8));
  }
  assert.equal(JSON.stringify({ tiles, resources }), before);
  const hidden = new ArtGraphics();
  drawTrails(hidden, trails, 30, 30, 40, 40, 32);
  assert.equal(hidden.parts.length, 0);
  const drawn = new ArtGraphics();
  drawTrails(drawn, trails, 0, 0, 13, 13, 32);
  assert.ok(drawn.parts.length > 0);
});

const tile = (type, elevation = type === 'water' ? 0 : 1) => ({ type, elevation });

test('only low sandy shores suppress cliff art; high coastal cliffs remain', () => {
  for (const type of ['sand', 'beach']) {
    assert.equal(isLowShore(tile(type), tile('water')), true);
    assert.equal(isLowShore(tile('water'), tile(type)), true);
    assert.equal(isLowShore(tile(type, 2), tile('water')), false);
  }
  assert.equal(isLowShore(tile('grass'), tile('water')), false);
  assert.equal(isLowShore(tile('mountain', 3), tile('water')), false);
  assert.equal(isLowShore(undefined, tile('water')), false);
});

test('edge rendering stays in the owner tile and never mutates world/collision data', () => {
  for (const here of ['beach', 'grass', 'tall_grass']) {
    for (const neighbor of ['water', 'grass', 'forest', 'mountain']) {
      const tiles = Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => tile(neighbor)));
      tiles[1][1] = tile(here);
      const before = structuredClone(tiles);
      const g = new ArtGraphics();
      drawTerrainEdges(g, tiles, 1, 1, 32);
      for (const [x, y] of g.bounds) assert.ok(x >= 32 && x <= 64 && y >= 32 && y <= 64, `${here}/${neighbor}: ${x},${y}`);
      assert.deepEqual(tiles, before);
    }
  }
});

test('terrain variation is deterministic across redraw order and uses bounded decoration', () => {
  for (const type of Object.keys(TERRAIN_COLORS)) {
    for (let x = 0; x < 12; x++) {
      const a = new ArtGraphics(), b = new ArtGraphics();
      drawTerrain(a, type, x, 5, 32);
      drawTerrain(b, 'water', 100, 100, 32);
      b.clear();
      drawTerrain(b, type, x, 5, 32);
      assert.deepEqual(a.parts, b.parts);
      assert.ok(a.parts.length <= 9, `${type} has ${a.parts.length} primitives`);
    }
  }
});

test('water wave endpoints match across tile seams', () => {
  for (let x = 0; x < 20; x++) {
    const a = new ArtGraphics(), b = new ArtGraphics();
    drawTerrain(a, 'water', x, 3, 32);
    drawTerrain(b, 'water', x + 1, 3, 32);
    assert.equal(a.path.at(-1).slice(1), b.path[0].slice(1));
  }
});

test('all resource variants and palm harvest states fit their cached texture', () => {
  for (const type of RESOURCE_ART_TYPES) for (let variant = 0; variant < 3; variant++) for (const quantity of [0, 1, 3]) {
    const g = new ArtGraphics();
    const layout = SpriteFactory.layout(type);
    assert.equal(drawResourceArt(g, type, layout.width / 2, layout.base, variant, quantity), true);
    for (const [x, y] of g.bounds) assert.ok(x >= 2 && x <= layout.width - 2 && y >= 2 && y <= layout.height - 2, `${type}: ${x},${y}`);
  }
});

test('leaf bedding stays below the player from north, south and on the same tile', () => {
  const source = fs.readFileSync(require.resolve('../src/services/phaser/GameManager.ts'), 'utf8');
  const ast = ts.createSourceFile('GameManager.ts', source, ts.ScriptTarget.Latest, true);
  const cls = ast.statements.find(ts.isClassDeclaration);
  const methods = cls.members.filter(m => ['createStructureObject', 'objectDepth'].includes(m.name?.getText(ast))).map(m => m.getText(ast));
  const js = ts.transpileModule(`class Preview { ${methods.join('\n')} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const preview = new Function('TS', 'paintStructure', `${js}; return new Preview();`)(32, () => false);
  Object.assign(preview, {
    scene: { add: { graphics: () => ({ setDepth(depth) { this.depth = depth; }, setY(y){this.y=y;}, setData() {} }) } },
    tileLift:()=>42, structureObjects: new Map(), drawStructure() {},
  });
  for (const y of [1, 10, 100]) {
    preview.createStructureObject({ id: 'bed', type: 'sleeping_spot', x: 5, y });
    const bed = preview.structureObjects.get('bed');
    assert.equal(bed.y,-42);
    assert.ok(bed.depth > 0, 'bedding must remain above the terrain');
    for (const playerY of [y - 1, y, y + 1]) assert.ok(bed.depth < playerY * 1000 + 3);
    preview.createStructureObject({ id: 'shelter', type: 'palm_shelter', x: 5, y });
    assert.ok(preview.structureObjects.get('shelter').depth > (y - 1) * 1000 + 3, 'upright shelters still occlude a player behind them');
  }
});

test('camp artwork keeps each footprint and uses the same shelter and bedding shapes during construction', () => {
  for (const [type, tiles] of [['sleeping_spot', 1], ['bed', 1], ['campfire', 1], ['arbeitsplatz', 1], ['palm_shelter', 2], ['wooden_shelter', 3], ['log_cabin', 4]]) {
    const finished = new ArtGraphics();
    const staged = new ArtGraphics();
    assert.equal(drawCamp(finished, type, 32, 94, 32, tiles), true);
    drawConstruction(staged, 32, 64, tiles * 32, 32, 1, false, type);
    assert.deepEqual(staged.parts.slice(0, finished.parts.length), finished.parts, type);
    for (const [x, y] of finished.bounds) {
      assert.ok(x >= 27 && x <= 32 + tiles * 32 + 5 && y <= 94 + 5, `${type}: ${x},${y}`);
    }
  }
  const narrow = new ArtGraphics();
  drawCamp(narrow, 'log_cabin', 32, 94, 32, 1);
  assert.ok(narrow.bounds.every(([x]) => x >= 28 && x <= 68), 'saved narrow cabins use their actual width');
});

test('landmark trees remain at least three times taller than ordinary wood trees', () => {
  const height = type => {
    const g = new ArtGraphics();
    drawResourceArt(g, type, 0, 0, 0, 3);
    return -Math.min(...g.bounds.map(point => point[1]));
  };
  assert.ok(height('large_tree') >= height('wood') * 3);
  assert.ok(height('banyan_tree') >= height('wood') * 3);
});

test('active jungle tree drawing removes vines when stripped but retains the tree', () => {
  const source = fs.readFileSync(require.resolve('../src/services/phaser/GameManager.ts'), 'utf8');
  const ast = ts.createSourceFile('GameManager.ts', source, ts.ScriptTarget.Latest, true);
  const cls = ast.statements.find(ts.isClassDeclaration);
  const method = cls.members.find(m => m.name?.getText(ast) === 'drawJungleCanopyTree').getText(ast);
  const js = ts.transpileModule(`class Preview { ${method} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const preview = new Function('drawTreeArt', 'TS', `${js}; return new Preview();`)(require('../src/services/phaser/TreeArt.ts').drawTreeArt, 32);
  const full = new ArtGraphics(), stripped = new ArtGraphics();
  preview.drawJungleCanopyTree(full, 4, 5, 12, false);
  preview.drawJungleCanopyTree(stripped, 4, 5, 12, true);
  assert.ok(stripped.parts.length > 0);
  assert.ok(full.parts.length > stripped.parts.length);
  assert.deepEqual(full.parts.slice(0, stripped.parts.length), stripped.parts);
});

test('texture cache reuses variants and only distinguishes meaningful harvest states', () => {
  const textures = new Set();
  let generated = 0, destroyed = 0;
  const scene = {
    textures: { exists: key => textures.has(key) },
    add: { graphics: () => Object.assign(new ArtGraphics(), {
      generateTexture(key, w, h) { assert.equal(w, 160); assert.equal(h, 192); textures.add(key); generated++; },
      destroy() { destroyed++; },
    }) },
  };
  for (let i = 0; i < 100; i++) SpriteFactory.texture(scene, 'wood', i % 3, i);
  assert.equal(generated, 3);
  for (let i = 0; i < 100; i++) SpriteFactory.texture(scene, 'palm_tree', 0, i);
  assert.equal(generated, 6);
  assert.notEqual(SpriteFactory.texture(scene, 'palm_tree', 0, 0), SpriteFactory.texture(scene, 'palm_tree', 0, 1));
  assert.equal(SpriteFactory.texture(scene, 'palm_tree', 0, 3), SpriteFactory.texture(scene, 'palm_tree', 0, 20));
  for (let i = 0; i < 100; i++) SpriteFactory.texture(scene, 'berry_bush', 0, i);
  assert.equal(generated, 9);
  assert.notEqual(SpriteFactory.texture(scene, 'berry_bush', 0, 0), SpriteFactory.texture(scene, 'berry_bush', 0, 1));
  assert.notEqual(SpriteFactory.texture(scene, 'berry_bush', 0, 1), SpriteFactory.texture(scene, 'berry_bush', 0, 3));
  assert.equal(SpriteFactory.texture(scene, 'berry_bush', 0, 3), SpriteFactory.texture(scene, 'berry_bush', 0, 20));
  for (const type of ['exotic_fruit', 'breadfruit_tree', 'cacao_tree']) {
    assert.notEqual(SpriteFactory.texture(scene, type, 0, 0), SpriteFactory.texture(scene, type, 0, 1));
    assert.notEqual(SpriteFactory.texture(scene, type, 0, 1), SpriteFactory.texture(scene, type, 0, 3));
    assert.equal(SpriteFactory.texture(scene, type, 0, 3), SpriteFactory.texture(scene, type, 0, 100));
    const empty = new ArtGraphics(), full = new ArtGraphics();
    drawResourceArt(empty, type, 80, 156, 0, 0);
    drawResourceArt(full, type, 80, 156, 0, 3);
    assert.ok(full.parts.length > empty.parts.length, 'harvested fruit must disappear from the crown');
  }
  assert.equal(SpriteFactory.texture(scene, 'unknown', 0, 1), null);
  assert.equal(destroyed, generated);
});

test('persistent construction art survives task cancellation and culls offscreen sites', () => {
  const source = fs.readFileSync(require.resolve('../src/services/phaser/GameManager.ts'), 'utf8');
  const ast = ts.createSourceFile('GameManager.ts', source, ts.ScriptTarget.Latest, true);
  const frame = ast.statements.find(ts.isClassDeclaration).members.find(m => m.name?.getText(ast) === 'onUpdate').getText(ast);
  assert.match(frame, /this\.updateConstructionArt\(\)/, 'construction art must be refreshed by the live frame loop');
  const method = ast.statements.find(ts.isClassDeclaration).members.find(m => m.name?.getText(ast) === 'updateConstructionArt').getText(ast);
  const js = ts.transpileModule('class Preview { '+method+' }', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let state = { world: { constructionSites: [{id:'site',target:'palm_shelter',x:2,y:3,width:2,work:1000,completed:200,phase:'build',supplied:true}] } };
  const draws = [];
  const preview = new Function('useWorldStore', 'drawConstruction', 'TS', js+';return new Preview();')(
    { getState: () => state }, (...args) => { draws.push(args); args[0].parts.push('site'); }, 32);
  const g = Object.assign(new ArtGraphics(), { setVisible(value) { this.visible = value; } });
  Object.assign(preview, { tileLift:()=>42, constructionGraphics: g, constructionArtKey: '', isInViewport: () => true });
  preview.updateConstructionArt();
  assert.equal(draws[0][2],3*32-42);
  assert.equal(draws[0][5], 0.2);
  preview.updateConstructionArt();
  assert.equal(draws.length, 1);
  preview.isInViewport = () => false;
  preview.updateConstructionArt();
  assert.equal(g.parts.length, 0);
  preview.isInViewport = () => true;
  preview.updateConstructionArt();
  assert.equal(draws.length, 2);
  state.world.constructionSites=[];
  preview.updateConstructionArt();
  assert.equal(g.parts.length, 0);
});

test('active cliff renderer preserves high coasts and only marks traversable height steps as ramps', () => {
  const source = fs.readFileSync(require.resolve('../src/services/phaser/GameManager.ts'), 'utf8');
  const ast = ts.createSourceFile('GameManager.ts', source, ts.ScriptTarget.Latest, true);
  const cls = ast.statements.find(ts.isClassDeclaration);
  const method = cls.members.find(m => m.name?.getText(ast) === 'renderCliffFaces').getText(ast);
  const js = ts.transpileModule(`class Preview { ${method} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const preview = new Function('drawCliffs', 'TS', `${js};return new Preview();`)((g, tiles, ...bounds) => {
    faces = collectCliffEdges(tiles, ...bounds.slice(0, 4));
    drawCliffs(g, tiles, ...bounds);
  }, 32);
  let faces = [];
  const check = (high, low) => {
    faces = [];
    preview.renderCliffFaces(new ArtGraphics(), { tileMap: [[high, low], [low, low]] }, 0, 0, 1, 1);
    return faces;
  };
  assert.equal(check(tile('beach'), tile('water')).length, 0);
  assert.ok(check(tile('beach', 2), tile('water')).length > 0);
  assert.ok(check(tile('forest', 2), { ...tile('forest', 1), isRamp: true }).every(edge => edge.ramp));
  assert.ok(check(tile('forest', 3), { ...tile('forest', 1), isRamp: true }).every(edge => !edge.ramp));
  assert.ok(check(tile('forest', 2), { ...tile('forest', 1), isRamp: true, walkable: false }).every(edge => !edge.ramp));
});

test('height contours include all four directions, but never duplicate a shared edge', () => {
  const tiles = Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => tile('grass', 1)));
  tiles[1][1] = { ...tile('forest', 2), isRamp: true };
  const before = structuredClone(tiles);
  const edges = collectCliffEdges(tiles, 0, 0, 2, 2);
  assert.deepEqual(edges.map(e => e.side).sort(), [0, 1, 2, 3]);
  assert.ok(edges.every(e => e.ramp));
  drawCliffs(new ArtGraphics(), tiles, 0, 0, 2, 2, 32);
  assert.deepEqual(tiles, before);
  assert.deepEqual(collectCliffEdges([], 0, 0, 2, 2), []);
});

test('ramps select terrain materials and join wide paths even at a camera boundary', () => {
  for (const [biome, material] of [['beach', 'sand'], ['mountain', 'stone'], ['forest', 'earth']]) {
    const tiles = Array.from({ length: 6 }, (_, y) => Array.from({ length: 6 }, (_, x) => ({
      ...tile(biome, y < 3 ? 2 : 1), isRamp: y === 2 && (x === 2 || x === 3),
    })));
    const edges = collectCliffEdges(tiles, 0, 0, 5, 5).filter(e => e.ramp);
    assert.equal(edges.length, 2);
    assert.ok(edges.every(e => e.rampMaterial === material));
    assert.ok(edges.every(e => e.joinsBefore || e.joinsAfter));
    const cropped = collectCliffEdges(tiles, 2, 2, 2, 2);
    assert.deepEqual(cropped[0], edges.find(e => e.x === 2));
    const a = new ArtGraphics(), b = new ArtGraphics();
    drawCliffs(a, tiles, 0, 0, 5, 5, 32);
    drawCliffs(b, tiles, 0, 0, 5, 5, 32);
    assert.deepEqual(a.parts, b.parts);
  }
});

test('diagonally touching plateaus keep separate closed contours', () => {
  const tiles = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => tile('grass', 1)));
  tiles[1][1] = tile('forest', 2); tiles[2][2] = tile('forest', 2);
  const edges = collectCliffEdges(tiles, 0, 0, 3, 3);
  const { next, previous } = connectCliffEdges(edges, 32);
  assert.equal(edges.length, 8);
  for (let i = 0; i < edges.length; i++) {
    let cursor = i;
    for (let step = 0; step < 4; step++) {
      assert.equal(previous[next[cursor]], cursor);
      cursor = next[cursor];
    }
    assert.equal(cursor, i);
  }
});

test('convex and concave corners meet without seams and stay stable during camera movement', () => {
  const tiles = Array.from({ length: 9 }, (_, y) => Array.from({ length: 9 }, (_, x) => tile('forest',
    x >= 2 && x <= 6 && y >= 2 && y <= 6 && !(x >= 5 && y === 4) ? 3 : 1)));
  const full = collectCliffEdges(tiles, 0, 0, 8, 8);
  const { previous, next } = connectCliffEdges(full, 32);
  for (let i = 0; i < full.length; i++) {
    assert.ok(next[i] >= 0 && previous[i] >= 0);
    const current = cliffSurface(full[i], full[previous[i]], full[next[i]], 32);
    const following = cliffSurface(full[next[i]], full[i], full[next[next[i]]], 32);
    for (const key of ['x', 'y', 'nx', 'ny']) assert.ok(Math.abs(current.at(-1)[key] - following[0][key]) < 1e-8);
    for (const p of current) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(Math.hypot(p.nx, p.ny) - 1) < 1e-8);
  }
  const cropped = collectCliffEdges(tiles, 1, 1, 7, 7);
  assert.deepEqual(cropped, full);
  const a = new ArtGraphics(), b = new ArtGraphics();
  drawCliffs(a, tiles, 0, 0, 8, 8, 32); drawCliffs(b, tiles, 1, 1, 7, 7, 32);
  assert.deepEqual(a.parts, b.parts);
  for (const [x, y] of a.bounds) assert.ok(Number.isFinite(x) && Number.isFinite(y));
});


test('pause freezes the complete world update and survives returning to the browser tab', () => {
  const source = fs.readFileSync(require.resolve('../src/services/phaser/GameManager.ts'), 'utf8');
  const ast = ts.createSourceFile('GameManager.ts', source, ts.ScriptTarget.Latest, true);
  const cls = ast.statements.find(ts.isClassDeclaration);
  const methods = cls.members.filter(m => ['onUpdate', 'onVisibilityChange'].includes(m.name?.getText(ast))).map(m => m.getText(ast));
  const js = ts.transpileModule(`class Preview { ${methods.join('\n')} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const state = { isPaused: true, phase: 'playing' };
  const doc = { hidden: false };
  const preview = new Function('useGameStore', 'document', `${js}; return new Preview();`)({ getState: () => state }, doc);
  let resumed = 0, paused = 0, worldUpdates = 0, quiet = 0;
  Object.assign(preview, {
    scene: {}, skipFrames: 0, updateConstructionArt() {},
    sounds: { quiet() { quiet++; } },
    updateWorldVisibility() { worldUpdates++; },
    game: { loop: { sleep() {}, wake() {}, resetDelta() {} } },
    gameLoop: { pause() { paused++; }, resume() { resumed++; } },
  });
  for (let i = 0; i < 600; i++) preview.onUpdate(100);
  assert.equal(worldUpdates, 0);
  doc.hidden = true;
  preview.onVisibilityChange();
  doc.hidden = false;
  preview.onVisibilityChange();
  assert.equal(paused, 1);
  assert.equal(quiet, 1);
  assert.equal(resumed, 0, 'tab return must preserve the open pause menu');
  state.isPaused = false;
  preview.onVisibilityChange();
  assert.equal(resumed, 1);
  preview.onUpdate(16); // tab-return frame is skipped after viewport maintenance
  assert.equal(worldUpdates, 1, 'normal gameplay resumes after closing the menu');
  state.phase = 'menu';
  preview.onUpdate(100);
  assert.equal(worldUpdates, 1, 'main menu must not simulate the world');
  state.phase = 'playing'; doc.hidden = true;
  preview.onUpdate(100);
  assert.equal(worldUpdates, 1, 'hidden tabs must not simulate the world');
});


function rainFixture(overrides = {}) {
  const source = fs.readFileSync(require.resolve('../src/services/phaser/GameManager.ts'), 'utf8');
  const ast = ts.createSourceFile('GameManager.ts', source, ts.ScriptTarget.Latest, true);
  const cls = ast.statements.find(ts.isClassDeclaration);
  const method = cls.members.find(m => m.name?.getText(ast) === 'updateWeather').getText(ast).replaceAll('GameManager.', 'Preview.');
  const js = ts.transpileModule(`class Preview { ${method} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const state = { nextRainDay: 2, nextRainAt: 1200000, rainEvent: null, devRain: false, isRaining: false,
    setNextRainAt(time) { this.nextRainAt = time; }, setRainEvent(event) { this.rainEvent = event; },
    setRaining(value) { this.isRaining = value; }, ...overrides };
  const filled = [];
  const world = { world: { structures: [{ id: 'collector', type: 'water_container' }] }, updateStructure(id, value) { filled.push([id, value]); } };
  const { nextRainTime } = require('../src/utils/rain.ts');
  const Preview = new Function('useGameStore', 'useWorldStore', 'DAY_DURATION_MS', 'nextRainTime', `${js}; return Preview;`)(
    { getState: () => state }, { getState: () => world }, 600000, nextRainTime);
  Preview.FIRE_EXTINGUISHING_TYPES = new Set(['rain']);
  const preview = new Preview();
  const counts = { stops: 0, knowledge: 0 };
  Object.assign(preview, { isRaining: false, devRainActive: false, rainTimer: 0,
    pickRainType() { this.rainType = 'rain'; this.rainDuration = 1000; }, initRainDrops() {},
    stopRain() { counts.stops++; }, checkRainKnowledge() { counts.knowledge++; }, extinguishCampfires() {} });
  return { state, preview, filled, counts };
}

test('rain can start throughout the day, persists until its end, and schedules 2-6 dry days', () => {
  for (const hour of [0, 3, 9, 14, 18, 23.99]) {
    const at = 600000 * (2 + hour / 24);
    const { state, preview, filled, counts } = rainFixture({ nextRainAt: at });
    preview.updateWeather(at - 1);
    assert.equal(preview.isRaining, false);
    preview.updateWeather(at);
    assert.equal(preview.isRaining, true);
    assert.equal(state.isRaining, true);
    assert.equal(filled.length, 1);
    assert.equal(counts.knowledge, 1);
    const event = state.rainEvent;
    assert.ok(state.nextRainAt - event.end >= 2 * 600000);
    assert.ok(state.nextRainAt - event.end <= 6 * 600000);
    preview.updateWeather(event.end - 1);
    assert.equal(preview.isRaining, true);
    preview.updateWeather(event.end);
    assert.equal(preview.isRaining, false);
    assert.equal(state.isRaining, false);
    assert.equal(state.rainEvent, null);
  }
});

test('multi-day rain restores its remaining duration without repeating rewards', () => {
  const event = { type: 'long_rain', start: 1200000, end: 3000000 };
  const { state, preview, filled, counts } = rainFixture({ rainEvent: event, nextRainAt: 5000000 });
  preview.updateWeather(2400000);
  assert.equal(preview.isRaining, true);
  assert.equal(preview.rainType, 'long_rain');
  assert.equal(preview.rainTimer, 12000);
  assert.equal(preview.rainDuration, 18000);
  assert.equal(filled.length, 0);
  assert.equal(counts.knowledge, 0);
  assert.equal(state.rainEvent, event);
  preview.updateWeather(event.end);
  assert.equal(preview.isRaining, false);
});

test('dev rain does not replace or reschedule the saved natural weather', () => {
  const { state, preview } = rainFixture({ nextRainAt: 5000000, devRain: true });
  preview.updateWeather(1200000);
  preview.updateWeather(9000000);
  assert.equal(preview.isRaining, true);
  assert.equal(state.nextRainAt, 5000000);
  assert.equal(state.rainEvent, null);
  state.devRain = false;
  preview.updateWeather(1300000);
  assert.equal(preview.isRaining, false);
});

test('rain duration boundaries match each type and dry intervals permit any clock hour', () => {
  const { RAIN_HOURS, randomRainDuration, nextRainTime } = require('../src/utils/rain.ts');
  const original = Math.random;
  try {
    for (const [type, [min, max]] of Object.entries(RAIN_HOURS)) {
      Math.random = () => 0;
      assert.equal(randomRainDuration(type), min * 600000 / 24);
      Math.random = () => 1 - Number.EPSILON;
      assert.ok(Math.abs(randomRainDuration(type) - max * 600000 / 24) < 0.00001);
    }
    assert.equal(RAIN_HOURS.storm[1], 6);
    assert.equal(RAIN_HOURS.long_rain[1], 72);
    assert.ok(RAIN_HOURS.downpour[1] < 1);
    for (let hour = 0; hour < 24; hour++) {
      Math.random = () => hour / 96;
      assert.ok(Math.abs(nextRainTime(0) / 600000 - (2 + hour / 24)) < 0.000001);
    }
  } finally { Math.random = original; }
});

test('legacy rain schedules get a persisted clock time instead of an afternoon window', () => {
  const { state, preview } = rainFixture({ nextRainAt: null });
  preview.updateWeather(0);
  const scheduled = state.nextRainAt;
  assert.ok(scheduled >= 1200000 && scheduled < 1800000);
  preview.updateWeather(100);
  assert.equal(state.nextRainAt, scheduled);
});

test('awakening reveals the beach continuously and completes in the gameplay pose', () => {
  const { awakeningFrame, INTRO_MS } = require('../src/services/game/awakening.ts');
  let prev = awakeningFrame(0);
  assert.equal(prev.cover, 1);
  assert.equal(prev.rise, 0);
  for (let ms = 1; ms <= INTRO_MS; ms++) {
    const frame = awakeningFrame(ms);
    for (const key of ['blur', 'closeup', 'cover', 'vignette']) {
      assert.ok(frame[key] <= prev[key] && frame[key] >= 0);
      assert.ok(prev[key] - frame[key] < 0.005);
    }
    assert.ok(frame.rise >= prev.rise && frame.rise <= 1);
    assert.equal(frame.first * frame.second, 0);
    prev = frame;
  }
  assert.deepEqual(prev, { cover: 0, blur: 0, closeup: 0, rise: 1, first: 0, second: 0, vignette: 0 });
});

test('beach camp uses ordinary walkable tiles and unoccupied building footprints', () => {
  const { beachCamp } = require('../src/services/phaser/beachCamp.ts');
  const w = beachCamp();
  assert.ok(w.tileMap[w.spawnY][w.spawnX].walkable);
  const occupied = new Set(w.resources.map(r => [r.x, r.y].join(',')));
  occupied.add([w.spawnX, w.spawnY].join(','));
  for (const s of w.structures) for (let dx=0; dx<(s.width ?? 1); dx++) {
    const key = [s.x+dx, s.y].join(',');
    assert.ok(w.tileMap[s.y][s.x+dx].walkable);
    assert.ok(!occupied.has(key));
    occupied.add(key);
  }
  assert.ok(w.structures.some(s => s.type === 'campfire' && s.fuel > 0));
});

test('rendered camp art follows depth and cleans up its sprite on removal', () => {
  const { paintStructure } = require('../src/services/phaser/IslandCamp.ts');
  let remove, removed = false;
  const sprite = { setOrigin(){return this}, setScale(){return this}, setDepth(d){ this.depth=d; return this }, destroy(){removed=true} };
  const g = { depth:101, fillStyle(){}, fillEllipse(){}, once(event, fn){assert.equal(event,'destroy');remove=fn},
    scene:{textures:{exists:()=>true,get:()=>({has:()=>true})},add:{image:()=>sprite}} };
  assert.equal(paintStructure(g,'palm_shelter',10,20),true);
  assert.ok(sprite.depth > g.depth && sprite.depth < g.depth+1);
  remove();
  assert.ok(removed);
  assert.equal(paintStructure(g,'water_container',10,20),false);
});

test('hillside preview starts below an actual two-tile uphill crossing', () => {
  const { beachCamp } = require('../src/services/phaser/beachCamp.ts');
  const w = beachCamp(true);
  const x = w.spawnX, y = w.spawnY;
  const paths = collectCliffEdges(w.tileMap, x-2,y-3,x+3,y).filter(e => e.ramp && e.side===2);
  assert.deepEqual(paths.map(e => e.x), [x,x+1]);
  assert.ok(paths.every(e => e.y===y-2 && e.difference===1));
  assert.ok(w.tileMap[y][x].walkable);
  assert.ok(!w.resources.some(r => r.x===x && r.y<=y && r.y>=y-2));
});

test('island sound selects footsteps, limits tool cadence and fades with distance, night and pause', () => {
  const source = fs.readFileSync(require.resolve('../src/services/game/IslandAudio.ts'), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const { IslandAudio, stepFor } = new Function('require','exports',js+';return exports;')(()=>({}),{});
  assert.equal(stepFor('beach',false),'sand');
  assert.equal(stepFor('dense_jungle',false),'leaves');
  assert.equal(stepFor('forest',true),'grass');
  const audio = new IslandAudio();
  const param = () => ({ setTargetAtTime(v){this.value=v} });
  audio.output={context:{currentTime:0},gain:param()};
  for (const key of ['sea','forest','night','fire']) audio.channels.set(key,{gain:{gain:param()},pan:{pan:param()}});
  const level = key => audio.channels.get(key).gain.gain.value;
  const world = { tileMap:[], structures:[{type:'campfire',fuel:2,x:1,y:0}] };
  audio.update(0,world,0,0,1,0,false);
  assert.ok(level('sea')>0 && level('fire')>0 && level('forest')>0 && level('night')===0);
  audio.update(500,world,15,0,0,1,false);
  assert.ok(level('sea')===0 && level('fire')===0 && level('forest')===0 && level('night')>0);
  audio.quiet();
  assert.equal(audio.output.gain.value,0);
  const hits=[];
  audio.play = a => hits.push(a);
  for (const t of [0,20,50,1000]) audio.work(t,true,'palm_shelter');
  audio.work(2000,false,'flint_knife');
  assert.deepEqual(hits,['hammer','hammer','stone']);
});

const { GroundCollision } = require('../src/services/phaser/GroundCollision.ts');

function testGround(resources = [], structures = []) {
  const tileMap = Array.from({length:9}, (_,y) => Array.from({length:9}, (_,x) => ({x,y,walkable:true, elevation:1})));
  const world = { width:9, tileMap, resources, structures };
  const collision = new GroundCollision();
  collision.rebuild(world);
  return { collision, world };
}

test('trunks stop fast crossings, allow sliding and let an overlapping save escape', () => {
  const { collision } = testGround([{type:'palm_tree', x:4, y:4, quantity:1}]);
  const stop = collision.move({x:144,y:220},0,-160);
  assert.ok(stop.y >= 158 && stop.y <= 160);
  const slide = collision.move(stop,35,-20);
  assert.ok(slide.x > 170 && slide.y < stop.y);
  assert.equal(collision.move({x:144,y:147},0,50).y,197);
});

test('shelter walls span multiple tiles and vanish when dismantled', () => {
  const { collision, world } = testGround([], [{type:'palm_shelter',x:4,y:4}]);
  for (const x of [144,176]) assert.equal(collision.move({x,y:200},0,-100).y,160);
  world.structures = [{type:'sleeping_spot',x:4,y:4}];
  collision.rebuild(world);
  assert.equal(collision.move({x:144,y:200},0,-100).y,100);
});

test('pass through pickups and gaps between trunks but stop at rocks', () => {
  const { collision } = testGround([
    {type:'wood',x:3,y:4,quantity:1}, {type:'wood',x:4,y:4,quantity:1},
    {type:'pebbles',x:4,y:5,quantity:1}, {type:'stone',x:4,y:2,quantity:4,maxQuantity:4}
  ]);
  assert.equal(collision.move({x:128,y:212},0,-100).y,112);
  assert.ok(collision.move({x:144,y:112},0,-90).y >= 95);
});

test('respect shore, map bounds and uphill ramps even on a long frame', () => {
  const { collision, world } = testGround();
  const up = () => collision.move({x:144,y:200},0,-100).y;
  world.tileMap[4][4].elevation = 2;
  assert.ok(up() >= 165);
  world.tileMap[4][4].isRamp = true;
  assert.equal(up(),100);
  world.tileMap[4][4].walkable = false;
  assert.ok(up() >= 165);
  assert.ok(collision.move({x:100,y:100},-200,0).x >= 5);
});

const { castawayFrame } = require('../src/services/phaser/IslandActors.ts');
const { harvestArt } = require('../src/services/phaser/IslandFlora.ts');

test('castaway uses 24 distinct steps per gait, mirrored diagonals and phase-aware stops', () => {
  for (const run of [0,1]) {
    const frames = new Set();
    for (let i=0;i<24;i++) {
      const motion = {phase:i/24, walk:1, run, work:0};
      const right = castawayFrame(Math.PI/4,motion,0,0);
      const left = castawayFrame(-Math.PI/4,motion,0,0);
      assert.equal(right.row,1);
      assert.deepEqual(left,{...right,flip:true});
      assert.equal(right.frame,i+24*run);
      frames.add(right.frame);
    }
    assert.equal(frames.size,24);
  }
  for (let i=0;i<8;i++) {
    const view = castawayFrame((i-4)*Math.PI/4,STILL_PLAYER,0,0);
    assert.equal(view.row,Math.abs(i-4));
    assert.equal(view.frame,48);
  }
  const stop = phase => castawayFrame(0,{...STILL_PLAYER,phase,walk:.6},0,0).frame;
  assert.notEqual(stop(0),stop(.5));
  assert.ok(stop(.99)>=64 && stop(.99)<112);
});

test('fruit and berry clusters stay attached as stock falls, and bare palms keep no harvest layers', () => {
  for (const type of ['exotic_fruit','berry_bush']) {
    const anchors = harvestArt(type,0,4).anchors;
    assert.notDeepEqual(anchors,harvestArt(type,1,4).anchors);
    for(let i=4;i>=0;i--) assert.deepEqual(harvestArt(type,0,i).anchors,anchors.slice(0,i));
  }
  assert.equal(harvestArt('palm_tree',1,5).nuts,4);
  for (let i=3;i>=0;i--) assert.equal(harvestArt('palm_tree',1,i).nuts,i);
  assert.ok(harvestArt('palm_tree',1,3).fronds>harvestArt('palm_tree',1,1).fronds);
  assert.equal(harvestArt('palm_tree',1,0).fronds,0);
});

test('pickup paths walk round a hut and reject a separated shore', () => {
  const {collision,world}=testGround([],[{type:'palm_shelter',x:3,y:4,width:3}]);
  const start={x:144,y:240},target={x:4,y:2};
  const route=collision.approach(start,target);
  assert.ok(route && route.length>1);
  let p=start;
  for (const q of route) {
    p=collision.move(p,q.x-p.x,q.y-p.y);
    assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<.2);
  }
  assert.ok(Math.hypot(p.x-144,p.y-80)<=32);
  for(const tile of world.tileMap[3])tile.walkable=false;
  assert.equal(collision.approach(start,target),null);
  assert.deepEqual(collision.approach({x:144,y:89},target),[]);
});

test('pickup markers exclude standing trees and depleted materials, and identify broken items',()=>{
  const {looseItem,lootColor}=require('../src/services/phaser/IslandLoot.ts');
  assert.equal(looseItem({type:'palm_tree',quantity:1}),false);
  assert.equal(looseItem({type:'sticks',quantity:0}),false);
  assert.equal(looseItem({type:'flint',quantity:1}),true);
  assert.notEqual(lootColor({resourceId:'stone_axe',durability:0}),lootColor({resourceId:'stone_axe',durability:3}));
});

test('canopy checks leaf pixels, fades for 250 ms and restores the original texture',()=>{
  const {Canopy}=require('../src/services/phaser/Canopy.ts');
  const canopy=new Canopy();
  const data=new Uint8ClampedArray(100*160*4);
  const art={width:100,height:160,getContext:()=>({getImageData:()=>({data})})};
  const source={key:'original',getSourceImage:()=>art};
  const noop=()=>{};
  const ctx={clearRect:noop,drawImage:noop,save:noop,beginPath:noop,rect:noop,clip:noop,translate:noop,scale:noop,
    createRadialGradient:()=>({addColorStop:noop}),fillRect:noop,restore:noop};
  let removed=false;
  const temp={key:'temp',context:ctx,refresh:noop,manager:{remove:()=>{removed=true}}};
  const tree={x:100,y:140,displayHeight:160,displayWidth:100,originX:.5,originY:1,scaleX:1,
    scene:{textures:{createCanvas:()=>temp}},texture:source,setTexture(key){this.texture=key==='temp'?temp:source}};
  canopy.reveal(tree,100,60,125);
  assert.equal(tree.texture,source);
  data.fill(255);
  canopy.reveal(tree,100,60,125);
  assert.equal(ctx.globalAlpha,.16);
  canopy.reveal(tree,100,60,125);
  assert.equal(ctx.globalAlpha,.32);
  canopy.reveal(tree,100,120,250);
  assert.equal(tree.texture,source);
  assert.ok(removed);
});

test('one nearby find is labelled, empty plants and ordinary trees stay quiet',()=>{
  const {closestLabel,clickableResource}=require('../src/services/phaser/IslandLoot.ts');
  for(const type of ['berry_bush','exotic_fruit','cacao_tree','breadfruit_tree','palm_tree']){
    assert.ok(clickableResource({type,quantity:1}));
    assert.equal(clickableResource({type,quantity:0}),false);
  }
  assert.equal(clickableResource({type:'wood',quantity:1}),false);
  const items=[1.4,1,0].map((x,i)=>({x,y:0,id:String(i),quantity:i===2?0:1}));
  assert.equal(closestLabel(items,0,0),'1');
  assert.equal(closestLabel(items,6,0),'');
});
test('click harvest can stop beside a solid fruit tree',()=>{
  const tree={x:4,y:4,type:'exotic_fruit',quantity:2};
  const {collision}=testGround([tree]);
  const path=collision.approach({x:48,y:144},tree);
  assert.deepEqual(path.at(-1),{x:112,y:144});
});

test('turtles stay whole and anchored when startled in either direction',()=>{
  const {drawBeachAnimal}=require('../src/services/phaser/IslandActors.ts');
  for(const facingLeft of [true,false]){
    const sprite={
      texture:{key:'island-actors'},frame:{name:15},depth:3,
      setPosition(x,y){this.xy=[x,y];return this},setVisible(){return this},
      setFrame(name){this.frame.name=name;return this},
      setFlipX(value){this.flip=value;return this},
      setDisplaySize(w,h){this.size=[w,h];return this},
      setCrop(...args){assert.equal(args.length,0,'no rectangular clipping')}
    };
    const g={scene:{textures:{exists:()=>true},add:{image:()=>sprite}},depth:3,visible:true,
      once(){},setPosition(){},fillStyle(){return this},fillEllipse(){return this}};
    for(const state of ['wander','hiding','idle']){
      assert.ok(drawBeachAnimal({px:80,py:90,stateTimer:500,state,facingLeft,g},'turtle'));
      assert.deepEqual(sprite.size,[36,36]);
      assert.deepEqual(sprite.xy,[80,90]);
      assert.equal(sprite.flip,facingLeft);
      assert.equal(sprite.frame.name,state==='wander'?17:15);
    }
  }
});

const {Relief,rise}=require('../src/services/phaser/Relief.ts');
test('a hillside projects its full vertical rise and a continuous walkable ramp',()=>{
  const {world}=testGround();
  for(const row of world.tileMap)for(const tile of row)tile.elevation=tile.y<4?2:1;
  world.tileMap[3][4].isRamp=true;
  const r=new Relief(world.tileMap);
  assert.equal(r.tile(4,2),rise);
  assert.equal(r.tile(4,5),0);
  assert.ok(Math.abs(r.lift(144,128)-rise/2)<3);
  assert.equal(r.project(144,144)-r.project(144,112),32+rise);
});
test('screen picking inverts steep slopes and adjoining cached patches agree',()=>{
  const {world}=testGround();
  for(const row of world.tileMap)for(const t of row)t.elevation=Math.min(4,1+Math.min(t.y,8-t.y,t.x,8-t.x));
  const r=new Relief(world.tileMap);
  for(let x=0;x<288;x+=7)for(let y=0;y<287;y+=1.75){
    assert.ok(r.project(x,y)<r.project(x,y+1));
    assert.ok(Math.abs(r.ground(x,r.project(x,y))-y)<.003);
  }
  const left=r.mesh(0,0,128),right=r.mesh(128,0,128);
  for(let j=0;j<left.n;j++){
    const a=5*(j*left.n+left.n-2),b=5*(j*right.n+1);
    assert.deepEqual(left.points.slice(a,a+5),right.points.slice(b,b+5));
  }
});
