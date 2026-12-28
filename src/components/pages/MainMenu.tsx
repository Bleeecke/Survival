import IslandAtlas from './IslandAtlas';
import ResourceIcon from '../game/ResourceIcon';
import { createNewGame, saveCurrent } from '../../services/saves/saveManager';
import { useJournalStore } from '../../store/journalStore';
import { useCraftingStore } from '../../store/craftingStore';
import { useNotificationStore } from '../../store/notificationStore';
import SaveSlotsModal from './SaveSlotsModal';
import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { usePlayerStore } from '../../store/playerStore';
import { useWorldStore } from '../../store/worldStore';
import { useTutorialStore } from '../../store/tutorialStore';
import { WorldGenerator } from '../../services/phaser/WorldGenerator';
import OptionsModal from './OptionsModal';
import IslandSettingsPanel from './IslandSettingsPanel';
import { resolveIslandSettings } from '../../data/islandConfig';
import { CHANGELOG, CURRENT_VERSION, CURRENT_DATE } from '../../data/changelog';

export default function MainMenu() {
  const [showSaves, setShowSaves] = useState(false);
  const [saveName, setSaveName] = useState('Meine Insel');
  const [creating, setCreating] = useState(false);
  const [showOptions,   setShowOptions]   = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [islandSettings, setIslandSettings] = useState(() => resolveIslandSettings());
  const [islandSeed, setIslandSeed] = useState('');
  const [generationError, setGenerationError] = useState('');

  const setPhase        = useGameStore(s => s.setPhase);
  const resetGame       = useGameStore(s => s.reset);
  const initPlayer      = usePlayerStore(s => s.initPlayer);
  const resetPlayer     = usePlayerStore(s => s.reset);
  const initializeWorld = useWorldStore(s => s.initializeWorld);
  const resetWorld      = useWorldStore(s => s.reset);
  const resetTutorial   = useTutorialStore(s => s.resetTutorial);
  const hasSave         = !!useWorldStore(s => s.world);

  const handleNewGame = async (camp = false, hillside = false, harvest = false, pack = false, tour: string | null = null) => {
    if (creating) return;
    setCreating(true);
    let world;
    try {
      const text = islandSeed.trim();
      if (text && !/^\d+$/.test(text)) throw new Error('Bitte einen nichtnegativen ganzzahligen Seed eingeben oder das Feld leer lassen.');
      const seed = text ? Number(text) : Math.floor(Math.random() * 1_000_000);
      world = tour!==null ? (await import('../../services/phaser/islandTour')).islandTour(tour) : camp ? (await import('../../services/phaser/beachCamp')).beachCamp(hillside, harvest) : new WorldGenerator().generate(seed, islandSettings);
      setGenerationError('');
    } catch (error) {
      setGenerationError(error instanceof Error ? error.message : 'Die Insel konnte nicht erstellt werden.');
      setCreating(false);
      return;
    }
    try {
      await createNewGame(tour!==null ? 'Inselreise' : hillside ? 'Aufgang' : harvest ? 'Ernte' : pack ? 'Inventar' : camp ? 'Strandlager' : saveName, () => {
        resetGame();
        useCraftingStore.setState({ job: null, failures: {}, message: '' });
        resetPlayer();
        resetWorld();
        resetTutorial();
        useTutorialStore.getState().dismissIntro();
        initPlayer('Player');
        initializeWorld(world);
        usePlayerStore.getState().movePlayer(world.spawnX, world.spawnY);
        const skipIntro = useGameStore.getState().devMode;
        useGameStore.getState().setIsNewGame(!skipIntro && !camp);
        if (camp) {
          useTutorialStore.getState().skipTutorial();
          usePlayerStore.getState().setDirection('up');
          for (const id of ['sticks', 'palm_leaf', 'flint', 'pebbles']) usePlayerStore.getState().addToInventory(id, 3);
          if (pack) {
            const player = usePlayerStore.getState();
            player.addToInventory('stone_axe',1);
            player.equip('rightHand','stone_axe');
            player.addToInventory('water',1);
            player.equip('belt0','water');
            for (const id of ['rope','coconut','food','shells']) player.addToInventory(id,id==='coconut'?1:3);
          }
          if (harvest) {
            usePlayerStore.getState().addToInventory('stone_axe', 1);
            usePlayerStore.getState().addToInventory('palm_leaf', 1); // Enough for a sleeping spot in the harvest demo.
          }
          // Existing camp knowledge is loaded silently like a restored island.
          useJournalStore.setState({ discoveryProgress: null });
        }
      });
      useNotificationStore.setState({ discoveryNotices: [] });
      setPhase('playing');
    } catch (error) {
      setGenerationError(error instanceof Error ? error.message : 'Spielstand konnte nicht erstellt werden.');
    } finally { setCreating(false); }
  };

  const started = useRef(false);
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (started.current || query.get('insel')==='karte' || !(query.has('insel') || query.has('lager') || query.has('hang') || query.has('ernte') || query.has('inventar'))) return;
    started.current = true;
    if(!query.has('inventar')) history.replaceState(null, '', location.pathname);
    void handleNewGame(true, query.has('hang'), query.has('ernte'), query.has('inventar'), query.get('insel'));
  });

  const handleLoadGame = () => {
    useGameStore.getState().setIsNewGame(false);
    setPhase('playing');
  };

  if(new URLSearchParams(location.search).get('insel')==='karte')return <IslandAtlas/>;
  return (
    <div className="island-home">
      <div className="home-panel">
        <h1>Survival</h1>
        <p className="home-subtitle">Gestrandet</p>

        {/* Version badge */}
        <button
          onClick={() => setShowChangelog(v => !v)}
          className="text-slate-500 hover:text-slate-300 text-xs mb-6 transition-colors"
        >
          v{CURRENT_VERSION} · {CURRENT_DATE} · Änderungen {showChangelog ? '▲' : '▼'}
        </button>

        {/* Changelog panel */}
        {showChangelog && (
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 mb-8 w-[480px] text-left max-h-[380px] overflow-y-auto">
            {CHANGELOG.map((entry, i) => (
              <div key={entry.version} className={i > 0 ? 'mt-5' : ''}>
                <div className="flex items-baseline gap-3 mb-2">
                  <span className={`font-bold text-sm ${i === 0 ? 'text-green-400' : 'text-slate-300'}`}>
                    v{entry.version}
                  </span>
                  <span className="text-slate-500 text-xs">{entry.date}</span>
                  {i === 0 && (
                    <span className="text-xs bg-green-800 text-green-300 px-2 py-0.5 rounded-full">aktuell</span>
                  )}
                </div>
                <ul className="space-y-0.5">
                  {entry.changes.map((change, j) => (
                    <li key={j} className="text-slate-400 text-xs flex gap-2">
                      <span className="text-slate-600 shrink-0">–</span>
                      <span>{change}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div className="home-actions">
          <IslandSettingsPanel settings={islandSettings} onChange={setIslandSettings} seed={islandSeed} onSeedChange={setIslandSeed} />
          {generationError && <p role="alert" className="max-w-sm text-sm text-red-300">{generationError}</p>}
          <label className="flex w-56 flex-col gap-1 text-left text-sm text-slate-300">
            Name des neuen Spielstands
            <input value={saveName} maxLength={60} onChange={e => setSaveName(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-white" />
          </label>
          <button
            disabled={creating || !saveName.trim()}
            onClick={() => handleNewGame()}
            className="w-56 py-3 bg-green-700 hover:bg-green-600 text-white font-bold rounded-xl transition-colors text-lg"
          >
            <ResourceIcon id="compass" size={36} />{creating ? 'Wird erstellt ...' : 'Neues Spiel'}
          </button>

          <button
            onClick={handleLoadGame}
            disabled={!hasSave || creating}
            className={`w-56 py-3 font-bold rounded-xl transition-colors text-lg ${
              hasSave
                ? 'bg-blue-700 hover:bg-blue-600 text-white'
                : 'bg-slate-700 text-slate-500 cursor-not-allowed'
            }`}
          >
            <ResourceIcon id="inventory" size={34} /> Weiterspielen
          </button>

          <button disabled={creating} onClick={() => { void saveCurrent().then(() => setShowSaves(true)).catch(error => setGenerationError(String(error))); }} className="w-56 rounded-xl bg-blue-900 py-3 text-lg font-bold text-white hover:bg-blue-800">
            <ResourceIcon id="journal" size={34} /> Spielstände laden
          </button>

          <button
            onClick={() => setShowOptions(true)}
            className="w-56 py-3 bg-slate-700 hover:bg-slate-600 text-slate-300 font-bold rounded-xl transition-colors text-lg"
          >
            <ResourceIcon id="build" size={34} /> Optionen
          </button>
        </div>


      </div>

      {showSaves && <SaveSlotsModal onClose={() => setShowSaves(false)} />}
      {showOptions   && <OptionsModal onClose={() => setShowOptions(false)} />}
    </div>
  );
}
