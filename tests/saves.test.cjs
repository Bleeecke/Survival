const fs = require('node:fs');
const ts = require('typescript');
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('fake-indexeddb/auto');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, filename);
const working = new Map();
const storage = { getItem: key => working.get(key) ?? null, setItem: (key, value) => working.set(key, value), removeItem: key => working.delete(key) };
global.localStorage = storage;
let reloads = 0;
global.window = { localStorage: storage, setInterval() {}, addEventListener() {}, location: { reload() { reloads++; } } };
global.document = { hidden: false, addEventListener() {} };
const { useGameStore: game } = require('../src/store/gameStore.ts');
const { usePlayerStore: player } = require('../src/store/playerStore.ts');
const { useWorldStore: world } = require('../src/store/worldStore.ts');
const { useJournalStore: journal } = require('../src/store/journalStore.ts');
const { useTutorialStore: tutorial } = require('../src/store/tutorialStore.ts');
const { useCraftingStore: craft } = require('../src/store/craftingStore.ts');
const { useSaveStore: saves } = require('../src/store/saveStore.ts');
const manager = require('../src/services/saves/saveManager.ts');
const { saveDatabase: db, validateSnapshot, installSnapshot } = require('../src/services/saves/saveDatabase.ts');
const { WorldGenerator } = require('../src/services/phaser/WorldGenerator.ts');
const tick = () => new Promise(resolve => setImmediate(resolve));

test('multiple save slots preserve legacy saves, independent worlds and failure recovery', async t => {
  world.getState().initializeWorld(new WorldGenerator().generate(42));
  player.getState().initPlayer('Legacy');
  game.setState({ phase: 'menu', elapsedTime: 1200000, rainEvent: { type: 'long_rain', start: 1000000, end: 2500000 } });
  journal.setState({ discoveries: [{ resourceId: 'flint', text: 'Found', discoveredAt: 1 }] });
  tutorial.setState({ currentStep: 4 });
  const legacySnapshot = manager.captureSnapshot();
  let legacyId, newId;

  await t.test('existing working save is migrated once, preserving player, weather, journal and tutorial', async () => {
    await manager.initializeSaves();
    await manager.initializeSaves();
    assert.equal((await db.list()).length, 1);
    legacyId = saves.getState().activeId;
    const record = await db.get(legacyId);
    assert.equal(record.name, 'Bisheriger Spielstand');
    assert.equal(record.day, 3);
    assert.deepEqual(record.snapshot, legacySnapshot);
  });

  await t.test('new game creates a separate slot and preserves the old island', async () => {
    const second = new WorldGenerator().generate(84);
    await manager.createNewGame('Second island', () => {
      game.getState().reset(); player.getState().reset(); journal.getState().reset(); tutorial.getState().resetTutorial();
      craft.setState({ job: null, failures: {}, message: '' });
      player.getState().initPlayer('New player');
      world.getState().initializeWorld(second);
    });
    await tick();
    newId = saves.getState().activeId;
    assert.notEqual(newId, legacyId);
    assert.equal((await db.list()).length, 2);
    assert.equal((await db.get(legacyId)).seed, 42);
    assert.equal((await db.get(newId)).seed, 84);
    assert.equal(JSON.parse((await db.get(newId)).snapshot.entries['survival-journal-save']).state.discoveries.length, 0);
  });

  await t.test('autosave only updates the active slot, including construction and crafting', async () => {
    player.getState().addToInventory('flint', 3);
    world.setState(s => ({ world: { ...s.world, constructionSites: [{ id: 'site', completed: 123 }], buildReservations: [] } }));
    craft.setState({ job: { recipeId: 'test', elapsed: 12, duration: 100, playerId: player.getState().player.id }, failures: { test: 2 } });
    await manager.saveCurrent();
    const old = await db.get(legacyId), current = await db.get(newId);
    assert.equal(old.snapshot.entries['survival-player-save'], legacySnapshot.entries['survival-player-save']);
    assert.ok(JSON.parse(current.snapshot.entries['survival-player-save']).state.player.inventory.items.some(i => i.resourceId === 'flint' && i.quantity === 3));
    assert.equal(JSON.parse(current.snapshot.entries['survival-world-save']).state.world.constructionSites[0].completed, 123);
    assert.equal(JSON.parse(current.snapshot.entries['survival-crafting-save']).state.job.elapsed, 12);
    assert.equal(JSON.parse(storage.getItem('survival-crafting-save')).state.job.elapsed, 12);
  });

  await t.test('copies are independent and rename survives later autosaves', async () => {
    await manager.copyCurrent('Checkpoint');
    assert.equal(saves.getState().activeId, newId);
    const copy = (await db.list()).find(s => s.name === 'Checkpoint');
    await manager.renameSlot(newId, 'Renamed island');
    await manager.saveCurrent();
    assert.equal((await db.get(newId)).name, 'Renamed island');
    await manager.deleteSlot(copy.id);
    assert.equal(await db.get(copy.id), undefined);
    await assert.rejects(manager.deleteSlot(newId), /anderen Spielstand/);
  });

  await t.test('failed save and failed new-game creation preserve previous slots and active data', async () => {
    const oldPut = db.put;
    db.put = async () => { throw new Error('QuotaExceededError'); };
    await assert.rejects(manager.saveCurrent(), /QuotaExceeded/);
    assert.match(saves.getState().error, /Speichern fehlgeschlagen/);
    db.put = oldPut;
    await manager.saveCurrent();
    let writes = 0;
    db.put = async record => { if (++writes > 1) throw new Error('QuotaExceededError'); await oldPut(record); };
    await assert.rejects(manager.createNewGame('Failed', () => {
      game.getState().reset(); player.getState().reset(); world.getState().reset();
      world.getState().initializeWorld(new WorldGenerator().generate(123));
    }), /QuotaExceeded/);
    db.put = oldPut;
    assert.equal(saves.getState().activeId, newId);
    assert.equal(world.getState().world.seed, 84);
    assert.equal((await db.list()).length, 2);
    await manager.saveCurrent();
  });

  await t.test('invalid imports cannot overwrite an existing slot; valid imports receive a new ID', async () => {
    await assert.rejects(manager.importSlot(new File(['{}'], 'invalid.json')), /format/);
    const old = await db.get(legacyId);
    await manager.importSlot(new File([JSON.stringify(old)], 'backup.json'));
    assert.equal((await db.list()).length, 3);
    assert.equal(saves.getState().activeId, newId);
    assert.equal((await db.list()).filter(s => s.seed === 42).length, 2);
  });

  await t.test('storage installation rolls back every key if a quota error interrupts loading', () => {
    const before = new Map(working);
    let attempts = 0;
    const failOnce = { ...storage, setItem(key, value) { if (++attempts === 3) throw new Error('QuotaExceededError'); storage.setItem(key, value); } };
    assert.throws(() => installSnapshot(failOnce, legacySnapshot, legacyId), /QuotaExceeded/);
    assert.deepEqual(working, before);
    assert.throws(() => validateSnapshot({ version: 2 }), /format/);
  });

  await t.test('loading restores the selected complete snapshot and leaves the outgoing save intact', async () => {
    await manager.loadSlot(legacyId);
    assert.equal(reloads, 1);
    assert.equal(storage.getItem('survival-active-slot'), legacyId);
    assert.equal(JSON.parse(storage.getItem('survival-world-save')).state.world.seed, 42);
    assert.equal(JSON.parse(storage.getItem('survival-game-save')).state.rainEvent.type, 'long_rain');
    assert.equal(JSON.parse(storage.getItem('survival-tutorial-save')).state.currentStep, 4);
    assert.equal(JSON.parse(storage.getItem('survival-journal-save')).state.discoveries[0].resourceId, 'flint');
    assert.equal(JSON.parse(storage.getItem('survival-game-save')).state.phase, 'playing');
    assert.equal((await db.get(newId)).seed, 84);
  });
});
