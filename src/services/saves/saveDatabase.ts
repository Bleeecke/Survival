export const SAVE_KEYS = ['survival-game-save', 'survival-player-save', 'survival-world-save', 'survival-journal-save', 'survival-tutorial-save', 'survival-crafting-save'] as const;
export type SaveKey = typeof SAVE_KEYS[number];
export interface SaveSnapshot { version: 1; entries: Record<SaveKey, string> }
export interface SaveRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  day: number;
  seed: number;
  dead: boolean;
  snapshot: SaveSnapshot;
}
export type SaveSummary = Omit<SaveRecord, 'snapshot'>;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('survival-save-slots', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('saves', { keyPath: 'id' });
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Bitte andere geöffnete Spiel-Tabs schließen und erneut versuchen.'));
    request.onsuccess = () => resolve(request.result);
  });
}

async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('saves', mode);
    const request = action(tx.objectStore('saves'));
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onabort = tx.onerror = () => { db.close(); reject(tx.error ?? request.error ?? new Error('Speichern fehlgeschlagen.')); };
  });
}

export const saveDatabase = {
  async list(): Promise<SaveSummary[]> {
    const records = await transaction<SaveRecord[]>('readonly', store => store.getAll());
    return records.map(({ snapshot, ...summary }) => { void snapshot; return summary; }).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  get: (id: string): Promise<SaveRecord | undefined> => transaction('readonly', store => store.get(id)),
  async put(record: SaveRecord): Promise<void> { await transaction('readwrite', store => store.put(record)); },
  async remove(id: string): Promise<void> { await transaction('readwrite', store => store.delete(id)); },
};

export function validateSnapshot(value: unknown): asserts value is SaveSnapshot {
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1 || !('entries' in value)) throw new Error('Unbekanntes Spielstandformat.');
  const entries = value.entries as Record<string, unknown>;
  if (!entries || typeof entries !== 'object') throw new Error('Spielstand ist unvollständig.');
  for (const key of SAVE_KEYS) {
    if (typeof entries[key] !== 'string') throw new Error('Spielstand ist unvollständig.');
    const envelope = JSON.parse(entries[key]);
    if (!envelope || !envelope.state || typeof envelope.state !== 'object' || (envelope.version ?? 0) !== 0) throw new Error('Spielstand kann nicht gelesen werden.');
  }
  const game = JSON.parse(entries['survival-game-save'] as string).state;
  const player = JSON.parse(entries['survival-player-save'] as string).state.player;
  const world = JSON.parse(entries['survival-world-save'] as string).state.world;
  const progress = JSON.parse(entries['survival-journal-save'] as string).state.discoveryProgress;
  if (progress != null && (!Array.isArray(progress.stations) || !Array.isArray(progress.ideas) ||
    progress.ideas.some((idea: { id?: unknown; discoveredAt?: unknown } | null) =>
      !idea || typeof idea.id !== 'string' || (idea.discoveredAt !== null && !Number.isFinite(idea.discoveredAt))))) {
    throw new Error('Spielstand enthält ungültige Entdeckungen.');
  }
  if (!Number.isFinite(game.elapsedTime) || game.elapsedTime < 0 || !player?.stats || !Array.isArray(player.inventory?.items)
    || !world || !Number.isFinite(world.seed) || !Array.isArray(world.resources) || !Array.isArray(world.structures)) throw new Error('Spielstand enthält ungültige Spieldaten.');
}

/** Replace the working save as a unit; keep the previous one if browser storage is full. */
export function installSnapshot(storage: Storage, snapshot: SaveSnapshot, activeId: string) {
  validateSnapshot(snapshot);
  const keys = [...SAVE_KEYS, 'survival-active-slot'];
  const previous = keys.map(key => storage.getItem(key));
  try {
    for (const key of SAVE_KEYS) storage.setItem(key, snapshot.entries[key]);
    storage.setItem('survival-active-slot', activeId);
  } catch (error) {
    for (const key of keys) storage.removeItem(key);
    keys.forEach((key, index) => {
      if (previous[index] === null) storage.removeItem(key);
      else storage.setItem(key, previous[index]!);
    });
    throw error;
  }
}
