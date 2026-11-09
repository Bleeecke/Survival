import { useGameStore } from '../../store/gameStore';
import { usePlayerStore } from '../../store/playerStore';
import { useWorldStore } from '../../store/worldStore';
import { useJournalStore } from '../../store/journalStore';
import { useTutorialStore } from '../../store/tutorialStore';
import { useCraftingStore } from '../../store/craftingStore';
import { useSaveStore } from '../../store/saveStore';
import { createId } from '../game/createId';
import { DAY_DURATION_MS } from '../../data/worldConfig';
import { restoreWorld } from '../phaser/restoreWorld';
import { installSnapshot, saveDatabase, validateSnapshot, SAVE_KEYS } from './saveDatabase';
import type { SaveSnapshot, SaveRecord } from './saveDatabase';

const ACTIVE_KEY = 'survival-active-slot';
let suspended = false;
let dirty = false;
let initialization: Promise<void> | undefined;
let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(store: { getState: () => T; persist: { getOptions: () => { partialize?: (state: T) => unknown; version?: number } } }): string {
  const options = store.persist.getOptions();
  return JSON.stringify({ state: options.partialize ? options.partialize(store.getState()) : store.getState(), version: options.version ?? 0 });
}

export function captureSnapshot(): SaveSnapshot {
  const { job, failures } = useCraftingStore.getState();
  return { version: 1, entries: {
    'survival-game-save': serialize(useGameStore),
    'survival-player-save': serialize(usePlayerStore),
    'survival-world-save': serialize(useWorldStore),
    'survival-journal-save': serialize(useJournalStore),
    'survival-tutorial-save': serialize(useTutorialStore),
    'survival-crafting-save': JSON.stringify({ state: { job, failures }, version: 0 }),
  } };
}

function recordFor(snapshot: SaveSnapshot, name: string, previous?: SaveRecord): SaveRecord {
  validateSnapshot(snapshot);
  const game = JSON.parse(snapshot.entries['survival-game-save']).state;
  const world = JSON.parse(snapshot.entries['survival-world-save']).state.world;
  return { id: previous?.id ?? createId(), name: name.trim().slice(0, 60) || 'Meine Insel',
    createdAt: previous?.createdAt ?? Date.now(), updatedAt: Date.now(),
    day: Math.floor(game.elapsedTime / DAY_DURATION_MS) + 1, seed: world.seed,
    dead: game.phase === 'dead' || JSON.parse(snapshot.entries['survival-player-save']).state.player.stats.health <= 0, snapshot };
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Der Browserspeicher ist nicht verfügbar.';
}

async function refresh() { useSaveStore.setState({ slots: await saveDatabase.list() }); }

function enqueue<T>(action: () => Promise<T>): Promise<T> {
  const result = queue.then(action);
  queue = result.catch(() => undefined);
  return result;
}

export async function saveCurrent(): Promise<void> {
  if (suspended || !useWorldStore.getState().world) return Promise.resolve();
  const id = useSaveStore.getState().activeId;
  if (!id) return Promise.reject(new Error('Kein Speicherplatz verfügbar. Bitte den aktuellen Stand als Datei sichern.'));
  // Capture synchronously, so a subsequent new game cannot change the queued save.
  const snapshot = captureSnapshot();
  dirty = false;
  return enqueue(async () => {
    try {
      const previous = await saveDatabase.get(id);
      if (!previous) throw new Error('Der aktive Speicherplatz wurde nicht gefunden.');
      const record = recordFor(snapshot, previous.name, previous);
      await saveDatabase.put(record);
      useSaveStore.setState({ lastSaved: record.updatedAt, error: '' });
      await refresh();
    } catch (error) {
      dirty = true;
      useSaveStore.setState({ error: `Speichern fehlgeschlagen: ${message(error)} Bitte als Datei sichern.` });
      throw error;
    }
  });
}

export async function initializeSaves(): Promise<void> {
  if (initialization) return initialization;
  initialization = (async () => {
    try {
      // Stores have synchronously hydrated the existing working save before this runs.
      const crafting = localStorage.getItem('survival-crafting-save');
      if (crafting) {
        try {
          const saved = JSON.parse(crafting).state;
          useCraftingStore.setState({ job: saved.job ?? null, failures: saved.failures ?? {} });
        } catch { /* Older saves have no crafting snapshot. */ }
      }
      const slots = await saveDatabase.list();
      let activeId = localStorage.getItem(ACTIVE_KEY);
      if (!slots.some(slot => slot.id === activeId)) activeId = null;
      if (useWorldStore.getState().world) {
        const snapshot = captureSnapshot();
        const previous = activeId ? await saveDatabase.get(activeId) : undefined;
        const record = recordFor(snapshot, previous?.name ?? 'Bisheriger Spielstand', previous);
        await saveDatabase.put(record);
        localStorage.setItem(ACTIVE_KEY, record.id);
        activeId = record.id;
      }
      useSaveStore.setState({ activeId, error: '' });
      await refresh();
      const changed = () => { if (!suspended) dirty = true; };
      for (const store of [useGameStore, usePlayerStore, useWorldStore, useJournalStore, useTutorialStore, useCraftingStore]) store.subscribe(changed);
      useCraftingStore.subscribe(({ job, failures }) => {
        if (suspended) return;
        try { localStorage.setItem('survival-crafting-save', JSON.stringify({ state: { job, failures }, version: 0 })); }
        catch { useSaveStore.setState({ error: 'Der Browserspeicher ist voll. Bitte als Datei sichern.' }); }
      });
      window.setInterval(() => { if (dirty) void saveCurrent().catch(() => undefined); }, 5000);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && dirty) void saveCurrent().catch(() => undefined);
      });
      window.addEventListener('pagehide', () => { if (dirty) void saveCurrent().catch(() => undefined); });
    } catch (error) {
      useSaveStore.setState({ error: `Spielstände konnten nicht geöffnet werden: ${message(error)} Dein bisheriger Stand bleibt erhalten.` });
    } finally { useSaveStore.setState({ ready: true }); }
  })();
  return initialization;
}

/** Back up the old slot before resetting stores; roll back failed creation. */
export async function createNewGame(name: string, prepare: () => void) {
  await saveCurrent();
  const previous = { game: useGameStore.getState(), player: usePlayerStore.getState(), world: useWorldStore.getState(),
    journal: useJournalStore.getState(), tutorial: useTutorialStore.getState(), crafting: useCraftingStore.getState() };
  const previousActiveId = useSaveStore.getState().activeId;
  suspended = true;
  try {
    prepare();
    const record = recordFor(captureSnapshot(), name);
    localStorage.setItem('survival-crafting-save', record.snapshot.entries['survival-crafting-save']);
    await enqueue(() => saveDatabase.put(record));
    localStorage.setItem(ACTIVE_KEY, record.id);
    useSaveStore.setState({ activeId: record.id, lastSaved: record.updatedAt, error: '' });
    await refresh();
  } catch (error) {
    useWorldStore.setState(previous.world);
    usePlayerStore.setState(previous.player);
    useJournalStore.setState(previous.journal);
    useTutorialStore.setState(previous.tutorial);
    useCraftingStore.setState(previous.crafting);
    useGameStore.setState(previous.game);
    if (previousActiveId) localStorage.setItem(ACTIVE_KEY, previousActiveId);
    else localStorage.removeItem(ACTIVE_KEY);
    useSaveStore.setState({ activeId: previousActiveId });
    localStorage.setItem('survival-crafting-save', JSON.stringify({ state: { job: previous.crafting.job, failures: previous.crafting.failures }, version: 0 }));
    throw error;
  } finally { suspended = false; dirty = true; }
}

export async function copyCurrent(name: string) {
  const snapshot = captureSnapshot();
  const record = recordFor(snapshot, name);
  await enqueue(() => saveDatabase.put(record));
  await refresh();
}

export async function loadSlot(id: string) {
  await saveCurrent();
  const record = await saveDatabase.get(id);
  if (!record) throw new Error('Spielstand nicht gefunden.');
  validateSnapshot(record.snapshot);
  restoreWorld(JSON.parse(record.snapshot.entries['survival-world-save']).state.world);
  suspended = true;
  try {
    const snapshot: SaveSnapshot = structuredClone(record.snapshot);
    const envelope = JSON.parse(snapshot.entries['survival-game-save']);
    envelope.state.phase = record.dead ? 'dead' : 'playing';
    envelope.state.isPaused = false;
    snapshot.entries['survival-game-save'] = JSON.stringify(envelope);
    installSnapshot(localStorage, snapshot, id);
    window.location.reload();
  } catch (error) { suspended = false; throw error; }
}

export async function renameSlot(id: string, name: string) {
  await enqueue(async () => {
    const record = await saveDatabase.get(id);
    if (!record) throw new Error('Spielstand nicht gefunden.');
    await saveDatabase.put({ ...record, name: name.trim().slice(0, 60) || record.name });
  });
  await refresh();
}

export async function deleteSlot(id: string) {
  if (id === useSaveStore.getState().activeId) {
    throw new Error('Lade zuerst einen anderen Spielstand, bevor du den aktiven löschst.');
  }
  await enqueue(() => saveDatabase.remove(id));
  await refresh();
}

export async function exportSlot(id?: string) {
  const record = id ? await saveDatabase.get(id) : recordFor(captureSnapshot(), useSaveStore.getState().slots.find(s => s.id === useSaveStore.getState().activeId)?.name ?? 'Meine Insel');
  if (!record) throw new Error('Spielstand nicht gefunden.');
  const url = URL.createObjectURL(new Blob([JSON.stringify(record)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `survival-${record.name.replace(/[^\p{L}\p{N}_-]/gu, '_')}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importSlot(file: File) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Die Spielstanddatei ist zu groß (maximal 20 MB).');
  const value = JSON.parse(await file.text());
  validateSnapshot(value?.snapshot);
  restoreWorld(JSON.parse(value.snapshot.entries['survival-world-save']).state.world);
  const record = recordFor(value.snapshot, typeof value.name === 'string' ? value.name : 'Importierter Spielstand');
  await enqueue(() => saveDatabase.put(record));
  await refresh();
}

export function clearWorkingSave() {
  for (const key of SAVE_KEYS) localStorage.removeItem(key);
  localStorage.removeItem(ACTIVE_KEY);
}
